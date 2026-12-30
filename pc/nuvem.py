"""Peça: PC. Conversa com o Supabase em nome do dono. Usa só o que já vem no Python.

A senha vai direto ao Supabase e nunca é guardada. Erro do serviço nunca aparece com o texto original.
"""

import http.client
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from email.utils import parsedate_to_datetime

import cofre

SENHA_ERRADA = "E-mail ou senha não conferem."
SEM_INTERNET = "Não consegui falar com o painel na internet. Confira a conexão e tente de novo."
OUTRA_CONTA = "Esta conta não é a do dono deste painel."
FOLGA = 60  # renova a sessão um minuto antes de ela vencer


class SemInternet(Exception):
    """Internet fora ou serviço sem responder: dá para tentar de novo depois."""


class SemLogin(Exception):
    """A sessão terminou: precisa digitar a senha de novo."""


class Recusado(Exception):
    """O serviço respondeu que não. Tentar de novo não adianta."""


class _Arquivo:
    """Um arquivo que sobe em pedaços, contando quanto já foi."""

    def __init__(self, aberto, tamanho, ao_andar):
        self.aberto, self.tamanho, self.ao_andar = aberto, tamanho, ao_andar

    def voltar(self):
        self.aberto.seek(0)
        self.foi, self.disse = 0, -1

    def read(self, quanto=-1):
        pedaco = self.aberto.read(quanto)
        self.foi += len(pedaco)
        porcento = self.foi * 100 // self.tamanho
        if porcento != self.disse:
            self.disse = porcento
            self.ao_andar(porcento)
        return pedaco


class Nuvem:
    def __init__(self, config):
        self.endereco, self.chave = config["endereco"], config["chave"]
        self.sessao = cofre.abrir()
        self.diferenca = 0  # quanto o relógio do servidor está à frente do relógio deste PC

    def agora(self):
        """A hora do servidor: o relógio do PC pode estar errado, e dele dependem os 7 dias."""
        return time.time() + self.diferenca

    def _pedir(self, caminho, metodo="GET", corpo=None, token=None, cabecalhos=(), receber=None):
        """Devolve (situação, resposta). Com receber, entrega a resposta em pedaços em vez de ler tudo."""
        arquivo = isinstance(corpo, _Arquivo)
        if arquivo:
            corpo.voltar()
        pedido = urllib.request.Request(self.endereco + caminho, method=metodo,
                                        data=corpo if arquivo or corpo is None else json.dumps(corpo).encode())
        pedido.add_header("apikey", self.chave)
        pedido.add_header("Content-Type", "application/json")
        for nome, valor in dict(cabecalhos).items():
            pedido.add_header(nome, valor)
        if token:
            pedido.add_header("Authorization", f"Bearer {token}")
        try:
            with urllib.request.urlopen(pedido, timeout=30) as resposta:
                if resposta.headers["Date"]:
                    self.diferenca = parsedate_to_datetime(resposta.headers["Date"]).timestamp() - time.time()
                if receber:
                    return resposta.status, receber(resposta)
                texto = resposta.read()
                return resposta.status, json.loads(texto) if texto else None
        except urllib.error.HTTPError as erro:
            with erro:
                if erro.code == 429 or erro.code >= 500:
                    raise SemInternet from None
                return erro.code, None
        except (OSError, http.client.HTTPException, ValueError):
            raise SemInternet from None

    # ---------- Login ----------

    def _guardar(self, resposta):
        self.sessao = {"token": resposta["access_token"], "renovar": resposta["refresh_token"],
                       "vence": time.time() + resposta["expires_in"]}
        cofre.guardar(self.sessao)

    def entrar(self, email, senha):
        """Devolve None se entrou, ou o que dizer. A mesma frase para e-mail que não existe e senha errada."""
        try:
            situacao, resposta = self._pedir("/auth/v1/token?grant_type=password", "POST", {"email": email, "password": senha})
            if situacao != 200:
                return SENHA_ERRADA
            self._guardar(resposta)
            if len(self.tabela("dono?select=id")) == 1:
                return None
            self.sair()
            return OUTRA_CONTA
        except (SemInternet, SemLogin, Recusado):
            self._esquecer()
            return SEM_INTERNET

    def _esquecer(self):
        self.sessao = None
        cofre.esquecer()

    def sair(self):
        try:
            self._pedir("/auth/v1/logout?scope=local", "POST", token=self._cracha())
        except (SemInternet, SemLogin):
            pass  # sem internet, a sessão guardada aqui some do mesmo jeito
        self._esquecer()

    def _cracha(self, renovar=False):
        if not self.sessao:
            raise SemLogin
        if renovar or self.sessao["vence"] - time.time() < FOLGA:
            situacao, resposta = self._pedir("/auth/v1/token?grant_type=refresh_token", "POST", {"refresh_token": self.sessao["renovar"]})
            if situacao != 200:
                self._esquecer()
                raise SemLogin
            self._guardar(resposta)
        return self.sessao["token"]

    # ---------- Banco e arquivos ----------

    def pedir(self, caminho, metodo="GET", corpo=None, cabecalhos=(), receber=None):
        situacao, resposta = self._pedir(caminho, metodo, corpo, self._cracha(), cabecalhos, receber)
        if situacao == 401:
            situacao, resposta = self._pedir(caminho, metodo, corpo, self._cracha(renovar=True), cabecalhos, receber)
        if not 200 <= situacao < 300:
            raise Recusado(situacao)
        return resposta

    def tabela(self, caminho, metodo="GET", corpo=None, preferir="return=representation"):
        return self.pedir(f"/rest/v1/{caminho}", metodo, corpo, {"Prefer": preferir})

    def baixar(self, nome, destino, ao_andar):
        """Baixa um arquivo do depósito "envios". Devolve quantos bytes chegaram."""
        def receber(resposta):
            total = 0
            with open(destino, "wb") as saida:
                while pedaco := resposta.read(256 * 1024):
                    total += saida.write(pedaco)
                    ao_andar()
            return total
        return self.pedir(f"/storage/v1/object/authenticated/envios/{urllib.parse.quote(nome, safe='')}", receber=receber)

    def subir_reel(self, nome, arquivo, tipo, ao_andar=lambda porcento: None):
        """Põe um arquivo no depósito "reels". Subir de novo com o mesmo nome troca o anterior."""
        tamanho = arquivo.stat().st_size
        with open(arquivo, "rb") as aberto:
            self.pedir(f"/storage/v1/object/reels/{nome}", "POST", _Arquivo(aberto, tamanho, ao_andar),
                       {"Content-Type": tipo, "Content-Length": str(tamanho), "x-upsert": "true"})

    def apagar(self, deposito, nomes):
        self.pedir(f"/storage/v1/object/{deposito}", "DELETE", {"prefixes": nomes})

    def apagar_envio(self, nome):
        self.apagar("envios", [nome])

    def listar(self, deposito):
        return self.pedir(f"/storage/v1/object/list/{deposito}", "POST", {"prefix": "", "limit": 1000})

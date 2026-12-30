"""Peça: PC. Atende a fila: busca o pedido, manda para o Transcritor, devolve o texto e apaga o arquivo da internet.
Também copia a lista de ideias para a Mini fábrica e leva ao painel os reels que ela deixou prontos.

Pode parar em qualquer ponto. O pedido continua como "fazendo" no banco, e ao voltar segue de onde estava:
o que já ficou pronto no Transcritor é aproveitado, e o banco só aceita um resultado por pedido.
"""

import ctypes
import json
import shutil
import time
from datetime import datetime
from pathlib import Path

import cofre
import ponte
from nuvem import Recusado, SemInternet
from transcritor import NAO_LIGOU, Caiu, Falhou, Ocupado, Transcritor, encontrar

ANDAMENTO = cofre.GUARDADO / "andamento.json"
SETE_DIAS, DUAS_HORAS, UMA_HORA = 7 * 86400, 2 * 3600, 3600
ESPACO = 1_000_000_000  # o que o plano gratuito guarda
SINAL, OLHAR = 30, 8  # segundos entre um sinal de vida e outro, e entre uma olhada na fila e outra
TENTATIVAS = 3
EM_ANDAMENTO = ("recebendo", "baixando_modelo", "preparando_audio", "transcrevendo")
QUALIDADES = {"rapida": "Rápida", "melhor": "Melhor"}

SEM_TRANSCRITOR = "Não achei o Transcritor (projeto 1) pronto para usar. Ele precisa estar na pasta vizinha, chamada transcritor, e já instalado."
VENCEU = "Passaram 7 dias e o arquivo foi apagado da internet. Se ainda precisar, envie de novo."
PELA_METADE = "O envio parou antes do fim, e nada ficou na internet. Escolha o arquivo e envie de novo."
SUMIU = "O arquivo não está mais na internet. Envie de novo."
CANCELADA = "A transcrição foi cancelada no Transcritor, no PC de casa."
PAROU = "A transcrição parou antes do fim. Feche outros programas no PC de casa, para liberar memória, e tente de novo."


class Tirado(Exception):
    """O pedido não está mais na fila: foi cancelado enquanto era feito."""


def instante(texto):
    return datetime.fromisoformat(texto).timestamp()


def manter_acordado(sim):
    """Enquanto transcreve, o PC não dorme sozinho. A tela pode apagar."""
    ctypes.windll.kernel32.SetThreadExecutionState(0x80000000 | (1 if sim else 0))


class Atendente:
    def __init__(self, nuvem, contar, parar):
        self.nuvem, self.contar, self.parar = nuvem, contar, parar
        self.transcritor = None
        self.ultimo_sinal = self.ultima_limpeza = self.ultima_entrega = float("-inf")
        self.recado = None  # o que o painel mostra sobre um reel que está subindo ou não coube
        cofre.GUARDADO.mkdir(exist_ok=True)
        for sobra in cofre.GUARDADO.glob("envio-*"):
            sobra.unlink(missing_ok=True)
        for sobra in ponte.SAIDA.glob("*"):
            if sobra.is_dir() and not (sobra.name.startswith("reel-") and (sobra / "dados.json").is_file()) and time.time() - sobra.stat().st_mtime > UMA_HORA:
                shutil.rmtree(sobra, ignore_errors=True)

    # ---------- O laço ----------

    def trabalhar(self):
        """Fica atendendo até o programa fechar. Só sai antes se a sessão terminar (SemLogin)."""
        espera = 5
        while not self.parar.is_set():
            try:
                fez = self.rodada()
                espera = 5
                self.parar.wait(0 if fez else OLHAR)
            except SemInternet:
                self.contar("Sem internet", "Não consegui falar com o painel. Vou tentar de novo sozinho.", "espera")
                self.parar.wait(espera)
                espera = min(espera * 2, 60)
            except Caiu:
                self.contar("O Transcritor não respondeu", NAO_LIGOU + " Vou tentar de novo sozinho.", "erro")
                self.parar.wait(20)

    def rodada(self):
        """Uma olhada na fila. Devolve True se fez algum pedido."""
        self.ideias()
        if self.entregar_reel():
            return True
        pasta = encontrar()
        if not pasta:  # sem ele não há o que transcrever: o painel mostra o PC como desligado
            self.contar("Falta o Transcritor", SEM_TRANSCRITOR, "erro")
            return False
        if not self.transcritor or self.transcritor.pasta != pasta:
            self.transcritor = Transcritor(pasta)
        self.sinal()
        self.limpar()
        # Primeiro o que ficou pela metade. Depois, o mais antigo da fila.
        for estado in ("fazendo", "esperando"):
            fila = self.nuvem.tabela(f"pedidos?estado=eq.{estado}&arquivo=not.is.null&order=criado.asc&limit=1")
            if fila and (estado == "fazendo" or self.mudar(fila[0], "esperando", estado="fazendo", porcento=0, mensagem=None)):
                self.fazer(fila[0], retomando=estado == "fazendo")
                return True
        self.contar("Ligado", "Esperando pedidos do painel.", "bom")
        return False

    def sinal(self):
        """Diz ao painel que o PC está ligado. A hora é o servidor que põe."""
        if time.monotonic() - self.ultimo_sinal >= SINAL:
            self.nuvem.tabela("computador", "POST", {"id": 1, "recado": self.recado}, "resolution=merge-duplicates,return=minimal")
            self.ultimo_sinal = time.monotonic()
            self.ideias()  # também no meio de uma transcrição longa

    def dizer(self, recado):
        """Muda o recado que o painel mostra. Repetir o mesmo não gasta nada."""
        if recado != self.recado:
            self.recado, self.ultimo_sinal = recado, float("-inf")
            self.sinal()

    def mudar(self, pedido, de, **dados):
        """Muda o pedido só se ele ainda estiver no estado esperado. Devolve se mudou."""
        return bool(self.nuvem.tabela(f"pedidos?id=eq.{pedido['id']}&estado=eq.{de}", "PATCH", dados))

    # ---------- Ideias e reels, com a Mini fábrica ----------

    def ideias(self):
        """Leva os recados da Mini fábrica ao painel e copia a lista de ideias para ela ler."""
        for ideia, estado in ponte.recados().items():
            self.nuvem.tabela(f"ideias?id=eq.{ideia}&estado=neq.pronta", "PATCH", {"estado": estado}, "return=minimal")
            ponte.avisado(ideia, estado)
        ponte.guardar_ideias(self.nuvem.tabela("ideias?estado=in.(lista,fazendo)&select=id,titulo,detalhes,estado&order=ordem.asc,criado.asc"))

    def entregar_reel(self):
        """Sobe o reel mais antigo da saída. Pode parar em qualquer ponto: repetir troca o mesmo reel, nunca cria outro."""
        fila = ponte.entregas()
        if not fila:
            self.dizer(None)
            return False
        if self.recado and time.monotonic() - self.ultima_entrega < 60:  # não coube ou foi recusado: olha de novo a cada minuto
            return False
        self.ultima_entrega = time.monotonic()
        pasta = fila[0]
        dados = ponte.ler(pasta)
        codigo, titulo = dados["reel"], dados["titulo"]
        usado = (sum(r["tamanho"] for r in self.nuvem.tabela(f"reels?id=neq.{codigo}&select=tamanho"))
                 + sum(p["tamanho"] for p in self.nuvem.tabela("pedidos?arquivo=not.is.null&select=tamanho")))
        if usado + dados["tamanho"] > ESPACO:
            self.contar("Um reel não coube no painel", f"“{titulo}” está guardado neste PC e sobe sozinho quando houver espaço. Apague no painel algo que não precise.", "espera")
            self.dizer(f"O reel “{titulo}” não coube no espaço da internet. Ele está guardado no PC de casa e sobe sozinho quando houver espaço."[:500])
            return False

        def andar(porcento):
            self.contar(f"Enviando o reel: {titulo}", f"{porcento}%" if porcento < 100 else "Conferindo e guardando...", "bom")
            self.sinal()  # num envio longo, o painel precisa saber que o PC continua ligado
        try:
            andar(0)
            self.nuvem.subir_reel(f"{codigo}.mp4", pasta / "video.mp4", "video/mp4", andar)
            self.nuvem.subir_reel(f"{codigo}.jpg", pasta / "capa.jpg", "image/jpeg")
            # Só depois dos dois arquivos o reel aparece na lista. E só então a ideia vira "pronta".
            self.nuvem.tabela("reels?on_conflict=id", "POST", {"id": codigo, "titulo": titulo, "duracao": dados["duracao"], "tamanho": dados["tamanho"],
                              "video": f"{codigo}.mp4", "capa": f"{codigo}.jpg"}, "resolution=merge-duplicates,return=minimal")
            if dados["ideia"]:
                self.nuvem.tabela(f"ideias?id=eq.{dados['ideia']}", "PATCH", {"estado": "pronta", "reel": codigo}, "return=minimal")
        except FileNotFoundError:
            return True  # a Mini fábrica desistiu deste reel ou já pôs outro no lugar
        except Recusado:
            self.contar("O painel não aceitou um reel", f"“{titulo}” continua guardado neste PC. Vou tentar de novo sozinho.", "erro")
            self.dizer(f"O painel não aceitou o reel “{titulo}”. Ele continua guardado no PC de casa, que vai tentar de novo."[:500])
            return False
        ponte.esquecer(pasta)
        self.dizer(None)
        return True

    # ---------- Um pedido ----------

    def fazer(self, pedido, retomando):
        self.contar(f"Fazendo: {pedido['nome']}", f"{QUALIDADES[pedido['qualidade']]}. Preparando...", "bom")
        manter_acordado(True)
        try:
            if not self.nuvem.tabela(f"transcricoes?pedido=eq.{pedido['id']}&select=id"):
                pronta = self.transcrever(pedido, retomando)
                self.nuvem.tabela("transcricoes?on_conflict=pedido", "POST", {**pronta, "nome": pedido["nome"], "pedido": pedido["id"], "qualidade": pedido["qualidade"]},
                                  "resolution=ignore-duplicates,return=minimal")
            # O texto já está salvo. Só agora o arquivo sai da internet, e só depois o pedido vira "pronto".
            self.nuvem.apagar_envio(pedido["arquivo"])
            self.mudar(pedido, "fazendo", estado="pronto", porcento=100, arquivo=None)
        except Falhou as erro:
            self.mudar(pedido, "fazendo", estado="erro", porcento=0, mensagem=str(erro)[:500])
        except Tirado:
            pass
        except Recusado:
            self.mudar(pedido, "fazendo", estado="erro", porcento=0, mensagem="O painel não aceitou o resultado. Tente de novo.")
        finally:
            manter_acordado(False)
        ANDAMENTO.unlink(missing_ok=True)

    def transcrever(self, pedido, retomando):
        nota = self.ler_nota(pedido) if retomando else {}
        self.transcritor.ligar()
        registro = nota.get("registro")
        if not registro and nota.get("mandou"):  # parou bem na hora de entregar: vê se ele já tinha recebido
            tarefa = self.transcritor.tarefa()
            if tarefa.get("nome") == pedido["nome"] and tarefa.get("qualidade") == pedido["qualidade"]:
                registro = tarefa["transcricao"]
        if registro:
            try:
                return self.acompanhar(pedido, registro)
            except Falhou:
                if nota["vezes"] >= TENTATIVAS:
                    raise
        elif nota.get("vezes", 0) >= TENTATIVAS:
            raise Falhou(PAROU)
        copia = cofre.GUARDADO / f"envio-{pedido['id']}{Path(pedido['arquivo']).suffix}"
        try:
            self.baixar(pedido, copia)
            nota = {"pedido": pedido["id"], "vezes": nota.get("vezes", 0) + 1, "mandou": True}
            self.anotar(nota)
            registro = self.entregar(pedido, copia)
            self.anotar({**nota, "registro": registro})
        finally:
            copia.unlink(missing_ok=True)
        return self.acompanhar(pedido, registro)

    def baixar(self, pedido, copia):
        self.contar(f"Fazendo: {pedido['nome']}", "Baixando o arquivo.", "bom")
        try:
            chegou = self.nuvem.baixar(pedido["arquivo"], copia, self.sinal)
        except Recusado:
            raise Falhou(SUMIU) from None
        if chegou != pedido["tamanho"]:
            raise SemInternet  # veio cortado: baixa de novo

    def entregar(self, pedido, copia):
        while True:
            try:
                return self.transcritor.mandar(copia, pedido["nome"], pedido["qualidade"])
            except Ocupado:
                self.contar("Esperando o Transcritor", "Ele está fazendo outra transcrição. O pedido do painel é o próximo.", "espera")
                self.sinal()
                if self.parar.wait(5):
                    raise SystemExit from None

    def acompanhar(self, pedido, registro):
        """Espera o Transcritor terminar, contando o andamento. A internet pode cair no meio sem atrapalhar."""
        contado, quando = 0, time.monotonic()
        while True:
            tarefa = self.transcritor.tarefa()
            minha = tarefa.get("transcricao") == registro
            if not minha or tarefa["etapa"] not in EM_ANDAMENTO:
                if pronta := self.transcritor.pronta(registro):
                    return pronta
                raise Falhou((tarefa.get("mensagem") or CANCELADA) if minha else PAROU)
            baixando = tarefa["etapa"] == "baixando_modelo"
            porcento = tarefa.get("porcento") or 0
            if baixando:
                self.contar(f"Fazendo: {pedido['nome']}", f"Baixando a qualidade {QUALIDADES[pedido['qualidade']]}, só desta vez: {porcento}%", "bom")
            elif tarefa["etapa"] == "transcrevendo":
                self.contar(f"Fazendo: {pedido['nome']}", f"{QUALIDADES[pedido['qualidade']]}, {porcento}%", "bom")
            try:
                self.sinal()
                if tarefa["etapa"] == "transcrevendo" and porcento != contado and (porcento >= contado + 5 or time.monotonic() - quando > 10):
                    contado, quando = porcento, time.monotonic()
                    if not self.mudar(pedido, "fazendo", porcento=min(porcento, 99)):
                        self.transcritor.cancelar()
                        raise Tirado
            except SemInternet:
                pass
            if self.parar.wait(1):
                raise SystemExit

    def anotar(self, nota):
        cofre.gravar(ANDAMENTO, json.dumps(nota).encode())

    def ler_nota(self, pedido):
        try:
            nota = json.loads(ANDAMENTO.read_text(encoding="utf-8"))
            return nota if nota["pedido"] == pedido["id"] else {}
        except (OSError, ValueError, KeyError, TypeError):
            return {}

    # ---------- Limpeza ----------

    def limpar(self):
        """Nada fica esquecido na internet. Roda ao ligar e de hora em hora."""
        if time.monotonic() - self.ultima_limpeza < UMA_HORA:
            return
        arquivos = self.nuvem.listar("envios")  # antes dos pedidos: um arquivo novo sempre tem pedido anotado
        pedidos = self.nuvem.tabela("pedidos?arquivo=not.is.null")
        agora = self.nuvem.agora()
        tamanhos = {a["name"]: (a.get("metadata") or {}).get("size") for a in arquivos}
        for p in pedidos:
            if p["estado"] == "erro" and p["errou"] and agora - instante(p["errou"]) > SETE_DIAS:
                self.nuvem.apagar_envio(p["arquivo"])
                self.mudar(p, "erro", arquivo=None, mensagem=VENCEU)
            elif p["estado"] == "enviando" and agora - instante(p["criado"]) > DUAS_HORAS:
                if tamanhos.get(p["arquivo"]) == p["tamanho"]:
                    self.mudar(p, "enviando", estado="esperando", porcento=0)
                else:
                    self.nuvem.apagar_envio(p["arquivo"])
                    self.mudar(p, "enviando", estado="erro", porcento=0, arquivo=None, mensagem=PELA_METADE)
        usados = {p["arquivo"] for p in pedidos if p["estado"] not in ("pronto", "cancelado")}
        for a in arquivos:
            if a["name"] not in usados and a.get("created_at") and agora - instante(a["created_at"]) > UMA_HORA:
                self.nuvem.apagar_envio(a["name"])
        # Um reel que parou no meio do envio e não vai continuar: sem linha na lista e fora da saída.
        soltos = self.nuvem.listar("reels")
        donos = {r["id"] for r in self.nuvem.tabela("reels?select=id")} | {ponte.ler(pasta)["reel"] for pasta in ponte.entregas()}
        nomes = [a["name"] for a in soltos if a["name"].split(".")[0] not in donos and a.get("created_at") and agora - instante(a["created_at"]) > UMA_HORA]
        if nomes:
            self.nuvem.apagar("reels", nomes)
        self.ultima_limpeza = time.monotonic()

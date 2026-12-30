"""Peça: PC. Usa o Transcritor (projeto 1) como a tela dele usa. Nada é mudado lá.

Se ele já estiver aberto, usa o que está aberto. Se não, liga sem abrir o navegador e fecha junto com este programa.
"""

import ctypes
import http.client
import json
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
from ctypes import wintypes
from pathlib import Path

PROJETO = Path(__file__).resolve().parent.parent
ANOTADO = PROJETO / "transcritor.txt"  # o caminho, se ele não for a pasta vizinha; fora do git
PORTAS = range(5151, 5161)
NAO_LIGOU = "O Transcritor não ligou. Abra o abrir.bat dele: a janela mostra o motivo."


class Falhou(Exception):
    """A transcrição não deu certo. O texto do erro é o que a pessoa lê no painel."""


class Ocupado(Exception):
    """O Transcritor está fazendo outra transcrição."""


class Caiu(Exception):
    """O Transcritor fechou ou não respondeu."""


class _Limites(ctypes.Structure):
    _fields_ = [("tempo_processo", ctypes.c_int64), ("tempo_grupo", ctypes.c_int64),
                ("opcoes", wintypes.DWORD), ("minimo", ctypes.c_size_t), ("maximo", ctypes.c_size_t),
                ("processos", wintypes.DWORD), ("afinidade", ctypes.c_size_t),
                ("prioridade", wintypes.DWORD), ("agenda", wintypes.DWORD),
                ("contadores", ctypes.c_uint64 * 6), ("memoria", ctypes.c_size_t * 4)]


def _fechar_junto(processo):
    """O Windows encerra o Transcritor quando este programa acabar, mesmo que acabe à força."""
    windows = ctypes.WinDLL("kernel32", use_last_error=True)
    windows.CreateJobObjectW.restype = wintypes.HANDLE
    windows.SetInformationJobObject.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
    windows.AssignProcessToJobObject.argtypes = [wintypes.HANDLE, wintypes.HANDLE]
    grupo = windows.CreateJobObjectW(None, None)
    # 0x2000: encerra junto. 0x1000: quem ele abrir fica de fora, para ter tempo de apagar as próprias cópias.
    limites = _Limites(opcoes=0x2000 | 0x1000)
    windows.SetInformationJobObject(grupo, 9, ctypes.byref(limites), ctypes.sizeof(limites))
    windows.AssignProcessToJobObject(grupo, int(processo._handle))
    return grupo  # nunca é fechado aqui: o Windows fecha quando este programa termina


def encontrar():
    """A pasta do Transcritor pronta para usar, ou None. Primeiro a anotada, depois a vizinha."""
    pastas = [PROJETO.parent / "transcritor"]
    if ANOTADO.is_file():
        pastas.insert(0, Path(ANOTADO.read_text(encoding="utf-8-sig").strip()))
    return next((p.resolve() for p in pastas if (p / "back" / "servidor.py").is_file() and (p / ".venv" / "Scripts" / "python.exe").is_file()), None)


class Transcritor:
    def __init__(self, pasta):
        self.pasta, self.porta, self._grupo = pasta, None, None

    def _pedir(self, porta, caminho, metodo="GET", corpo=None, tamanho=0, espera=30):
        pedido = urllib.request.Request(f"http://127.0.0.1:{porta}{caminho}", method=metodo, data=corpo, headers={"X-Transcritor": "1"})
        if corpo is not None:
            pedido.add_header("Content-Length", str(tamanho))
            pedido.add_header("Content-Type", "application/octet-stream")
        try:
            with urllib.request.urlopen(pedido, timeout=espera) as resposta:
                return resposta.status, resposta.read()
        except urllib.error.HTTPError as erro:
            with erro:
                return erro.code, erro.read()
        except (OSError, http.client.HTTPException):
            raise Caiu from None

    def _aberto(self):
        """A porta em que este Transcritor, e não outro programa, está aberto."""
        for porta in PORTAS:
            try:
                dados = json.loads(self._pedir(porta, "/api/estado", espera=3)[1])
                if dados.get("app") == "transcritor" and Path(dados["pasta"]) == self.pasta:
                    return porta
            except (Caiu, ValueError, KeyError, AttributeError, TypeError):
                pass
        return None

    def ligar(self):
        self.porta = self._aberto()
        if self.porta:
            return
        processo = subprocess.Popen(
            [str(self.pasta / ".venv" / "Scripts" / "python.exe"), "-X", "utf8", str(self.pasta / "back" / "servidor.py"), "--sem-navegador"],
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=subprocess.CREATE_NO_WINDOW)
        self._grupo = _fechar_junto(processo)
        for _ in range(90):
            time.sleep(1)
            self.porta = self._aberto()
            if self.porta:
                return
            if processo.poll() is not None:
                break
        raise Caiu

    def tarefa(self):
        """O que ele está fazendo agora: etapa, porcento, nome e o número no histórico."""
        return json.loads(self._pedir(self.porta, "/api/estado")[1])["tarefa"]

    def mandar(self, arquivo, nome, qualidade):
        """Entrega o arquivo. Devolve o número da transcrição no histórico dele."""
        partes = urllib.parse.urlencode({"nome": nome, "qualidade": qualidade})
        with open(arquivo, "rb") as corpo:
            situacao, resposta = self._pedir(self.porta, f"/api/transcricoes?{partes}", "POST", corpo, arquivo.stat().st_size, espera=300)
        if situacao == 409:
            raise Ocupado
        dados = json.loads(resposta)
        if situacao != 200:
            raise Falhou(dados["mensagem"])
        tarefa = self.tarefa()
        if tarefa.get("id") != dados["id"]:
            raise Caiu
        return tarefa["transcricao"]

    def pronta(self, registro):
        """O texto pronto, do jeito que o painel guarda, ou None se esta transcrição não terminou."""
        situacao, resposta = self._pedir(self.porta, f"/api/transcricoes/{int(registro)}")
        if situacao != 200:
            return None
        dados = json.loads(resposta)
        legenda = self._pedir(self.porta, f"/api/transcricoes/{int(registro)}/srt")[1].decode("utf-8")
        return {"nome": dados["nome"], "duracao": dados["duracao_seg"], "paragrafos": dados["paragrafos"], "legenda": legenda}

    def cancelar(self):
        self._pedir(self.porta, "/api/cancelar", "POST", b"", 0)

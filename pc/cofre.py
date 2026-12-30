"""Peça: PC. Guarda a sessão com a proteção do Windows: só este usuário, neste computador, consegue abrir."""

import ctypes
import json
import os
from ctypes import wintypes
from pathlib import Path

GUARDADO = Path(__file__).resolve().parent / "guardado"  # fora do git
SESSAO = GUARDADO / "sessao.bin"
SEM_PERGUNTAR = 1


class _Pacote(ctypes.Structure):
    _fields_ = [("tamanho", wintypes.DWORD), ("dados", ctypes.POINTER(ctypes.c_char))]


def _windows(funcao, conteudo):
    entrada = _Pacote(len(conteudo), ctypes.cast(ctypes.create_string_buffer(conteudo, len(conteudo)), ctypes.POINTER(ctypes.c_char)))
    saida = _Pacote()
    if not getattr(ctypes.windll.crypt32, funcao)(ctypes.byref(entrada), None, None, None, None, SEM_PERGUNTAR, ctypes.byref(saida)):
        raise OSError("O Windows não abriu o que estava guardado.")
    try:
        return ctypes.string_at(saida.dados, saida.tamanho)
    finally:
        ctypes.windll.kernel32.LocalFree(ctypes.cast(saida.dados, ctypes.c_void_p))


def gravar(arquivo, conteudo):
    """Troca o arquivo de uma vez: se a luz cair no meio, fica o antigo inteiro."""
    GUARDADO.mkdir(exist_ok=True)
    novo = arquivo.with_suffix(".novo")
    with open(novo, "wb") as saida:
        saida.write(conteudo)
        saida.flush()
        os.fsync(saida.fileno())
    os.replace(novo, arquivo)


def guardar(sessao):
    gravar(SESSAO, _windows("CryptProtectData", json.dumps(sessao).encode()))


def abrir():
    """A sessão guardada, ou None se não há ou se ela é de outro usuário ou computador."""
    try:
        return json.loads(_windows("CryptUnprotectData", SESSAO.read_bytes()))
    except (OSError, ValueError):
        return None


def esquecer():
    SESSAO.unlink(missing_ok=True)

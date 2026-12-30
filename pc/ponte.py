"""Peça: PC. A ponte com a Mini fábrica (projeto 2). Ela não vai à internet: troca recados com o programa do painel.

Uso, sempre chamado pela Mini fábrica. A resposta sai em JSON.
  ponte.py proxima                 a próxima ideia da lista
  ponte.py comecar IDEIA           avisa que o reel desta ideia começou
  ponte.py devolver IDEIA          a ideia volta para a lista
  ponte.py desistir REEL           o reel não sobe mais, se ainda estava esperando
  ponte.py entregar --reel CODIGO --titulo T --duracao S --video V --capa C [--ideia IDEIA]
"""

import argparse
import json
import re
import shutil
import sys
import time
import uuid
from pathlib import Path

import cofre

IDEIAS = cofre.GUARDADO / "ideias.json"  # a lista, copiada do painel pelo programa enquanto ele está ligado
SAIDA = cofre.GUARDADO / "saida"  # o que falta levar ao painel: recados e reels prontos
LIMITE = 50_000_000
VALE_POR = 120  # segundos: mais velha que isso, a lista pode ter mudado
DESLIGADO = "O programa do painel não está ligado neste PC, ou está sem internet. Abra o ligar-pc.bat, na pasta do painel, e espere aparecer “Ligado”."


class Impede(Exception):
    """Algo que impede a ação, já explicado em português."""


def codigo(texto):
    if not re.fullmatch(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}", texto):
        raise argparse.ArgumentTypeError("código inválido")
    return texto


def guardar_ideias(ideias):
    try:
        cofre.gravar(IDEIAS, json.dumps({"quando": time.time(), "ideias": ideias}, ensure_ascii=False).encode())
    except PermissionError:
        pass  # a Mini fábrica está lendo neste instante: na próxima volta, daqui a segundos, vai


def recados():
    """Os avisos sobre ideias que ainda não chegaram ao painel: {ideia: estado}."""
    return {arquivo.stem: arquivo.read_text(encoding="ascii") for arquivo in SAIDA.glob("*.ideia")}


def avisado(ideia, estado):
    """O recado chegou ao painel. Se a Mini fábrica escreveu outro nesse meio-tempo, ele fica para a próxima volta."""
    if recados().get(ideia) == estado:
        (SAIDA / f"{ideia}.ideia").unlink(missing_ok=True)


def ler(pasta):
    return json.loads((pasta / "dados.json").read_text(encoding="utf-8"))


def esquecer(pasta):
    """Primeiro os dados: sem eles a pasta já não é uma entrega, mesmo que o resto demore a sair."""
    (pasta / "dados.json").unlink(missing_ok=True)
    shutil.rmtree(pasta, ignore_errors=True)


def entregas():
    """Os reels que esperam subir, do mais antigo para o mais novo."""
    return sorted((pasta for pasta in SAIDA.glob("reel-*") if (pasta / "dados.json").is_file()), key=lambda pasta: pasta.stat().st_ctime)


def avisar(ideia, estado):
    SAIDA.mkdir(parents=True, exist_ok=True)
    novo = SAIDA / f"{ideia}.novo"
    novo.write_text(estado, encoding="ascii")
    novo.replace(SAIDA / f"{ideia}.ideia")


def proxima():
    try:
        guardado = json.loads(IDEIAS.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        raise Impede(DESLIGADO) from None
    if abs(time.time() - guardado["quando"]) > VALE_POR:
        raise Impede(DESLIGADO)
    mudou = recados()
    subindo = {ler(pasta)["ideia"] for pasta in entregas()}  # o reel destas já está pronto
    ideias = [{**ideia, "estado": mudou.get(ideia["id"], ideia["estado"])} for ideia in guardado["ideias"] if ideia["id"] not in subindo]
    fila = [i for i in ideias if i["estado"] == "fazendo"] + [i for i in ideias if i["estado"] == "lista"]
    return {"ideia": fila[0] if fila else None, "restam": max(len(fila) - 1, 0)}


def desistir(reel):
    pastas = [pasta for pasta in entregas() if ler(pasta)["reel"] == reel]
    for pasta in pastas:
        esquecer(pasta)
    return {"esperava": bool(pastas)}


def entregar(pedido):
    tamanho = pedido.video.stat().st_size
    if not 0 < tamanho <= LIMITE:
        raise Impede("A cópia deste vídeo passa de 50 MB e não cabe no painel. O original continua no PC.")
    SAIDA.mkdir(parents=True, exist_ok=True)
    montando = SAIDA / f"montando-{uuid.uuid4()}"
    montando.mkdir()
    try:
        shutil.copyfile(pedido.video, montando / "video.mp4")
        shutil.copyfile(pedido.capa, montando / "capa.jpg")
        (montando / "dados.json").write_text(json.dumps({
            "reel": pedido.reel, "ideia": pedido.ideia, "titulo": pedido.titulo.strip()[:200] or "Reel", "duracao": pedido.duracao, "tamanho": tamanho},
            ensure_ascii=False), encoding="utf-8")
        # Só entra na fila inteiro, com nome próprio: uma versão mais nova não atropela a que está subindo.
        antigas = [pasta for pasta in entregas() if ler(pasta)["reel"] == pedido.reel]
        montando.rename(SAIDA / f"reel-{time.time_ns()}")
        for pasta in antigas:
            esquecer(pasta)
    finally:
        shutil.rmtree(montando, ignore_errors=True)
    try:
        ligado = abs(time.time() - json.loads(IDEIAS.read_text(encoding="utf-8"))["quando"]) <= VALE_POR
    except (OSError, ValueError, KeyError):
        ligado = False
    return {"tamanho": tamanho, "ligado": ligado}


def main():
    leitor = argparse.ArgumentParser(usage=__doc__, add_help=False)
    acoes = leitor.add_subparsers(dest="acao", required=True)
    acoes.add_parser("proxima")
    for nome in ("comecar", "devolver"):
        acoes.add_parser(nome).add_argument("ideia", type=codigo)
    acoes.add_parser("desistir").add_argument("reel", type=codigo)
    acao = acoes.add_parser("entregar")
    acao.add_argument("--reel", type=codigo, required=True)
    acao.add_argument("--ideia", type=codigo)
    acao.add_argument("--titulo", required=True)
    acao.add_argument("--duracao", type=float, required=True)
    acao.add_argument("--video", type=Path, required=True)
    acao.add_argument("--capa", type=Path, required=True)
    pedido = leitor.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        if pedido.acao == "proxima":
            resposta = proxima()
        elif pedido.acao == "desistir":
            resposta = desistir(pedido.reel)
        elif pedido.acao == "entregar":
            resposta = entregar(pedido)
        else:
            avisar(pedido.ideia, "fazendo" if pedido.acao == "comecar" else "lista")
            resposta = {}
    except Impede as motivo:
        resposta = {"problema": str(motivo)}
    except OSError:
        resposta = {"problema": "Não consegui gravar na pasta do painel. Confira se há espaço livre no disco e tente de novo."}
    print(json.dumps(resposta, ensure_ascii=False))


if __name__ == "__main__":
    main()

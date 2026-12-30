"""Mostra o painel só neste computador, antes de ele ir para a internet.

Usa só o que já vem no Python. Uso: abrir.bat, ou python ferramentas/ver.py [--sem-navegador]
"""

import json
import re
import socket
import sys
import threading
import urllib.request
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import ligacao
import protecoes

PROJETO = Path(__file__).resolve().parent.parent
FRONT = PROJETO / "front"
CONFERIR = "/conferir/"  # a página dos testes de acesso: só existe aqui, nunca vai para a internet
PORTAS = range(5191, 5201)
SINAL = "/sinal-do-painel"
# O Windows às vezes diz o tipo errado de um arquivo, e o navegador se recusa a usar.
TIPOS = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
         ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".mp4": "video/mp4", ".json": "application/json"}


class Pedido(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, **TIPOS}
    faltam = None  # quantos bytes de um pedaço de vídeo ainda faltam mandar

    def do_GET(self):
        if self.headers.get("Host", "").split(":")[0] not in ("127.0.0.1", "localhost"):
            self.send_error(403)
        elif self.path == SINAL:
            self.mandar({"painel": str(PROJETO)})
        elif self.path == "/config.json":
            self.mandar(ligacao.ler())
        else:
            super().do_GET()

    def mandar(self, dados):
        corpo = json.dumps(dados).encode()
        self.send_response(200)
        self.send_header("Content-Type", TIPOS[".json"])
        self.send_header("Content-Length", str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)

    def translate_path(self, caminho):
        if caminho.startswith(CONFERIR):
            nome = caminho[len(CONFERIR):].split("?")[0] or "index.html"
            return str(PROJETO / "ferramentas" / "conferir" / Path(nome).name)
        return super().translate_path(caminho)

    def send_head(self):
        """Entrega só o pedaço pedido de um vídeo. Sem isto, não dá para pular para o meio dele."""
        self.faltam = None
        pedaco = re.fullmatch(r"bytes=(\d+)-(\d*)", self.headers.get("Range", ""))
        arquivo = Path(self.translate_path(self.path))
        if not pedaco or not arquivo.is_file():
            return super().send_head()
        total = arquivo.stat().st_size
        inicio, fim = int(pedaco[1]), min(int(pedaco[2] or total - 1), total - 1)
        if inicio > fim:
            self.send_error(416)
            return None
        aberto = open(arquivo, "rb")
        aberto.seek(inicio)
        self.faltam = fim - inicio + 1
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(str(arquivo)))
        self.send_header("Content-Range", f"bytes {inicio}-{fim}/{total}")
        self.send_header("Content-Length", str(self.faltam))
        self.end_headers()
        return aberto

    def copyfile(self, origem, saida):
        try:
            if self.faltam is None:
                super().copyfile(origem, saida)
            else:
                saida.write(origem.read(self.faltam))
        except ConnectionError:
            pass  # o navegador desistiu deste pedaço: é normal em vídeo

    def list_directory(self, _):
        self.send_error(404)

    def end_headers(self):
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-store")
        for nome, valor in protecoes.cabecalhos(ligacao.ler().get("endereco", "")).items():
            self.send_header(nome, valor)
        super().end_headers()

    def log_message(self, *_):
        pass


class Servidor(ThreadingHTTPServer):
    request_queue_size = 64  # o navegador pede muitos arquivos juntos; com a fila de 5, um era recusado e a tela ficava em branco
    allow_reuse_address = False  # no Windows, reaproveitar deixaria dois programas na mesma porta

    def server_bind(self):
        self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()

    def handle_error(self, *_):
        if not isinstance(sys.exc_info()[1], ConnectionError):
            super().handle_error(*_)


def ja_aberto(porta):
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{porta}{SINAL}", timeout=2) as resposta:
            return json.load(resposta).get("painel") == str(PROJETO)
    except (OSError, ValueError, AttributeError):
        return False


def main():
    abrir = webbrowser.open if "--sem-navegador" not in sys.argv else lambda _: None
    for porta in PORTAS:
        endereco = f"http://127.0.0.1:{porta}"
        try:
            servidor = Servidor(("127.0.0.1", porta), partial(Pedido, directory=str(FRONT)))
        except OSError:
            if ja_aberto(porta):
                print("O painel já estava aberto. Mostrando a tela no navegador.")
                abrir(endereco)
                return 0
            continue
        linha = "=" * 60
        print(f"\n{linha}\n  O PAINEL ESTÁ ABERTO, SÓ NESTE COMPUTADOR\n{linha}\n")
        print(f"  Se o navegador não abrir, digite lá:\n  {endereco}\n")
        print("  Deixe esta janela aberta enquanto olha o painel.")
        print(f"  Para fechar, feche esta janela no X.\n{linha}", flush=True)
        threading.Timer(0.5, abrir, [endereco]).start()
        servidor.serve_forever()
    print("Não consegui abrir o painel: outros programas estão ocupando as portas que ele usa.\n"
          "Reinicie o computador e abra o abrir.bat de novo.")
    return 1


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(0)

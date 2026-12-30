"""Peça: PC. A janela do programa que atende o painel. Abre pelo ligar-pc.bat."""

import ctypes
import os
import queue
import sys
import threading
import time
import tkinter as tk
from pathlib import Path
from tkinter import messagebox

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "ferramentas"))

import ligacao  # noqa: E402
import ponte  # noqa: E402
from atender import Atendente  # noqa: E402
from nuvem import Nuvem, Recusado, SemLogin  # noqa: E402

TITULO = "Painel: o PC de casa"
FUNDO, CARTAO, TINTA, SUAVE, VERDE, VERMELHO, OURO = "#eef2f1", "#ffffff", "#14231f", "#51625c", "#0b6652", "#b3261e", "#a86a00"
CORES = {"bom": VERDE, "espera": OURO, "erro": VERMELHO}
JA_EXISTE, NEGADO = 183, 5


def ja_aberto():
    """Só um programa por computador. O segundo mostra a janela do primeiro e termina."""
    windows = ctypes.WinDLL("kernel32", use_last_error=True)
    windows.CreateMutexW.restype = ctypes.c_void_p
    vaga = windows.CreateMutexW(None, False, "Global\\painel-o-pc-de-casa")  # o Windows solta quando o programa acaba
    if ctypes.get_last_error() not in (JA_EXISTE, NEGADO):
        return False
    if vaga:  # quem não vai ficar não segura a vaga, nem por um instante
        windows.CloseHandle(ctypes.c_void_p(vaga))
    for _ in range(50):  # o primeiro pode ainda estar abrindo
        if janela := ctypes.windll.user32.FindWindowW("TkTopLevel", TITULO):
            ctypes.windll.user32.ShowWindow(janela, 9)
            ctypes.windll.user32.SetForegroundWindow(janela)
            break
        time.sleep(0.1)
    return True


class Janela:
    def __init__(self, nuvem):
        self.nuvem = nuvem
        self.avisos = queue.Queue()  # só a janela mexe na tela: o trabalho manda recados por aqui
        self.parar = threading.Event()
        self.fazendo = False
        self.raiz = raiz = tk.Tk()
        raiz.title(TITULO)
        self.escala = raiz.winfo_fpixels("1i") / 96  # telas com aumento de letra
        raiz.configure(bg=FUNDO, padx=22, pady=20)
        raiz.resizable(False, False)
        raiz.protocol("WM_DELETE_WINDOW", self.fechar)
        self.quadro = None
        if nuvem.sessao:
            self.mostrar_trabalho()
        else:
            self.mostrar_login()
        self.olhar_avisos()

    def _novo_quadro(self):
        if self.quadro:
            self.quadro.destroy()
        self.quadro = tk.Frame(self.raiz, bg=CARTAO, padx=22, pady=20)
        self.quadro.pack(fill="both")
        return self.quadro

    def _texto(self, texto, tamanho=11, cor=TINTA, forte=False, **onde):
        rotulo = tk.Label(self.quadro, text=texto, bg=CARTAO, fg=cor, justify="left", anchor="w", wraplength=int(440 * self.escala),
                          font=("Segoe UI", tamanho, "bold" if forte else "normal"))
        rotulo.pack(fill="x", **onde)
        return rotulo

    def _botao(self, texto, acao, principal=False):
        botao = tk.Button(self.quadro, text=texto, command=acao, font=("Segoe UI", 11, "bold" if principal else "normal"), relief="flat", cursor="hand2",
                          bg=VERDE if principal else FUNDO, fg="white" if principal else TINTA, activebackground=VERDE if principal else FUNDO,
                          activeforeground="white" if principal else TINTA, padx=14, pady=7)
        botao.pack(fill="x" if principal else None, anchor="w", pady=(16, 0))
        return botao

    # ---------- Entrar ----------

    def mostrar_login(self, aviso=""):
        self._novo_quadro()
        self._texto("Ligar este PC ao painel", 16, forte=True)
        self._texto("Use o mesmo e-mail e a mesma senha do painel. É só desta vez: a senha não é guardada, e a sessão fica protegida pelo Windows.", 10, SUAVE, pady=(4, 6))
        self.email = self._campo("E-mail")
        self.senha = self._campo("Senha", show="•")
        self.aviso = self._texto(aviso, 10, VERMELHO, pady=(8, 0))
        self.entrar = self._botao("Entrar", self.tentar_entrar, principal=True)
        self.senha.bind("<Return>", lambda _: self.tentar_entrar())
        self.email.bind("<Return>", lambda _: self.senha.focus_set())
        self.email.focus_set()

    def _campo(self, nome, **dados):
        self._texto(nome, 10, forte=True, pady=(8, 2))
        campo = tk.Entry(self.quadro, font=("Segoe UI", 12), relief="solid", bd=1, **dados)
        campo.pack(fill="x", ipady=5)
        return campo

    def tentar_entrar(self):
        email, senha = self.email.get().strip(), self.senha.get()
        self.senha.delete(0, "end")
        if not email or not senha or str(self.entrar["state"]) == "disabled":
            self.aviso["text"] = "Escreva o e-mail e a senha."
            return
        self.entrar.configure(state="disabled", text="Entrando...")
        self.aviso["text"] = ""
        threading.Thread(target=lambda: self.avisos.put(("entrou", self.nuvem.entrar(email, senha))), daemon=True).start()

    # ---------- Trabalhar ----------

    def mostrar_trabalho(self):
        self._novo_quadro()
        self.situacao = self._texto("Ligando...", 16, VERDE, forte=True)
        self.detalhe = self._texto("", 11, pady=(6, 0))
        self._texto("Deixe esta janela aberta, ou minimizada, para o PC atender o painel. Se ela for fechada, os pedidos esperam.", 10, SUAVE, pady=(14, 0))
        self._botao("Sair da conta", self.sair)
        self.parar = threading.Event()
        self.trabalho = threading.Thread(target=self.trabalhar, args=(self.parar,), daemon=True)
        self.trabalho.start()

    def trabalhar(self, parar):
        contar = lambda *recado: self.avisos.put(("situacao", recado))  # noqa: E731
        while not parar.is_set():
            try:
                Atendente(self.nuvem, contar, parar).trabalhar()
            except SemLogin:
                self.avisos.put(("sessao", None))
                return
            except SystemExit:
                return
            except Recusado:
                contar("O painel não aceitou o pedido", "O banco pode estar numa versão antiga. Peça ao Claude para rodar de novo o arquivo 1-banco.sql no Supabase. Vou tentar outra vez em um minuto.", "erro")
                parar.wait(60)
            except Exception as erro:  # um defeito não pode derrubar o programa em silêncio
                contar("Algo deu errado", f"Vou tentar de novo em um minuto. Se continuar, mostre isto ao suporte do curso: {type(erro).__name__}.", "erro")
                parar.wait(60)

    def olhar_avisos(self):
        while not self.avisos.empty():
            tipo, recado = self.avisos.get()
            if tipo == "situacao" and not self.parar.is_set():
                titulo, detalhe, cor = recado
                self.fazendo = titulo.startswith("Fazendo")
                self.situacao.configure(text=titulo, fg=CORES[cor])
                self.detalhe["text"] = detalhe
            elif tipo == "entrou":
                self.mostrar_login(recado) if recado else self.mostrar_trabalho()
            elif tipo == "sessao":
                self.mostrar_login("Sua sessão terminou. Entre de novo.")
            elif tipo == "saiu":
                self.mostrar_login()
        self.raiz.after(150, self.olhar_avisos)

    def _confirma(self):
        return not self.fazendo or messagebox.askyesno(
            TITULO, "Há uma transcrição em andamento.\n\nSe você continuar, ela para agora e recomeça quando o programa abrir de novo.\n\nContinuar?", default="no")

    def sair(self):
        if not self._confirma():
            return
        self.parar.set()
        self.fazendo = False
        self.situacao.configure(text="Saindo...", fg=SUAVE)
        self.detalhe["text"] = ""

        def terminar():
            self.trabalho.join(40)
            self.nuvem.sair()
            ponte.IDEIAS.unlink(missing_ok=True)
            self.avisos.put(("saiu", None))
        threading.Thread(target=terminar, daemon=True).start()

    def fechar(self):
        if self._confirma():
            self.parar.set()
            self.raiz.destroy()


def main():
    ctypes.windll.shcore.SetProcessDpiAwareness(1)  # letras nítidas em tela com aumento
    if ja_aberto():
        return
    config = ligacao.ler()
    if not config.get("endereco"):
        tk.Tk().withdraw()
        messagebox.showerror(TITULO, config.get("problema") or "Falta ligar o painel ao Supabase. Preencha o ligacao.txt, como na aula 7.03, e abra de novo.")
        return
    Janela(Nuvem(config)).raiz.mainloop()
    os._exit(0)  # não espera um pedido à internet que ainda esteja no meio


if __name__ == "__main__":
    try:
        main()
    except Exception as problema:
        messagebox.showerror(TITULO, f"O programa não conseguiu abrir. Mostre isto ao suporte do curso: {type(problema).__name__}.")

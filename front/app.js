// Peça: FRONT. Decide qual tela aparece e cuida do topo do site.

import dados from "./dados.js";
import { botao, confirmar, el, recado } from "./pecas.js";
import entrar from "./telas/entrar.js";
import ideias from "./telas/ideias.js";
import inicio from "./telas/inicio.js";
import reels from "./telas/reels.js";
import senhaNova from "./telas/senha.js";
import transcricoes from "./telas/transcricoes.js";

const TELAS = { inicio, transcricoes, reels, ideias };
const NOMES = { inicio: "Início", transcricoes: "Transcrições", reels: "Reels", ideias: "Ideias" };
const tela = document.getElementById("tela");
const topo = document.getElementById("topo");
const pc = document.getElementById("pc");
let atualizar = null; // o que a tela aberta faz quando os dados mudam
let carregado = false; // os dados desta sessão já chegaram pelo menos uma vez

function pintarPc() {
  const { ligado } = dados.computador();
  pc.className = `pc ${ligado ? "ligado" : "desligado"}`;
  pc.textContent = ligado ? "PC ligado" : "PC desligado";
}

/** Busca os dados antes da primeira tela, para a lista não piscar vazia. */
async function buscar() {
  tela.replaceChildren(el("p", { classe: "vazio" }, "Carregando..."));
  try {
    await dados.carregar();
    carregado = true;
    mostrar();
  } catch (erro) {
    if (dados.entrou()) tela.replaceChildren(el("p", { classe: "aviso erro", role: "alert" }, erro.message), botao("Tentar de novo", buscar));
  }
}

function mostrar(aviso) {
  document.querySelectorAll("dialog").forEach((caixa) => caixa.close());
  atualizar = null;
  const dentro = dados.entrou();
  topo.hidden = !dentro;
  document.body.classList.toggle("fora", !dentro);
  if (!dentro) {
    carregado = false;
    document.title = dados.trocando() ? "Senha nova | Painel" : "Entrar | Painel";
    tela.replaceChildren();
    (dados.trocando() ? senhaNova : entrar)(tela, mostrar, aviso);
    return;
  }
  const [pedida, detalhe] = location.hash.replace(/^#\/?/, "").split("/");
  const nome = Object.hasOwn(TELAS, pedida) ? pedida : "inicio";
  document.title = `${NOMES[nome]} | Painel`;
  topo.querySelectorAll("nav a").forEach((link) => {
    if (link.hash === `#/${nome}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  pintarPc();
  if (!carregado) return void buscar();
  tela.replaceChildren();
  atualizar = TELAS[nome](tela, detalhe);
  scrollTo(0, 0);
}

function ligar() {
  document.getElementById("faixa").hidden = !dados.exemplo;
  document.getElementById("sair").addEventListener("click", async () => {
    if (dados.enviando() && !(await confirmar("Sair agora?", "Ainda há um arquivo sendo enviado. Se você sair, o envio é cancelado.", "Sair e cancelar o envio"))) return;
    await dados.sair();
    history.replaceState(null, "", location.pathname + location.search);
    mostrar();
    recado("Você saiu do painel.");
  });
  addEventListener("hashchange", () => {
    mostrar();
    tela.focus({ preventScroll: true });
  });
  dados.aoMudar(() => {
    if (!dados.entrou()) return;
    pintarPc();
    atualizar?.();
  });
  dados.aoCair(mostrar);
  // Saiu ou entrou em outra aba: esta acompanha.
  addEventListener("storage", (e) => (e.key === null || e.key === "painel-sessao") && dados.entrou() === topo.hidden && mostrar());
}

const seguro = location.protocol === "https:" || ["127.0.0.1", "localhost"].includes(location.hostname); // sem o cadeado, só neste PC
if (!seguro) {
  location.replace(`https://${location.host}/`);
} else if (dados.problema) {
  document.body.classList.add("fora");
  tela.append(el("p", { classe: "aviso erro", role: "alert" }, dados.problema));
} else {
  ligar();
  mostrar(await dados.chegar());
}

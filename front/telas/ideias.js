// Peça: FRONT. Tela 5: ideias de reel. Anotar, editar, ordenar e apagar.

import dados from "../dados.js";
import { botao, confirmar, copiar, el, recado, tentar } from "../pecas.js";

const FRASE = "faz o próximo reel da lista";

function campos(ideia = {}) {
  const titulo = el("input", { maxlength: 120, required: true, value: ideia.titulo, placeholder: "Ex.: Por que o céu é azul" });
  const detalhes = el("textarea", { maxlength: 2000, rows: 3, placeholder: "O que não pode faltar? Pode deixar em branco." });
  detalhes.value = ideia.detalhes ?? "";
  return { titulo, detalhes, nos: [el("label", {}, "Ideia", titulo), el("label", {}, "Anotações", detalhes)] };
}

/** Salva com o botão desligado, para dois cliques não criarem duas ideias. */
async function umaVez(formulario, acao) {
  const salvar = formulario.querySelector("[type=submit]");
  if (salvar.disabled) return false;
  salvar.disabled = true;
  const deu = await tentar(acao);
  salvar.disabled = false;
  return deu;
}

export default function ideias(tela) {
  let editando = null, movendo = false, pintado = "";
  const lista = el("ol", { classe: "ideias" });
  const prontas = el("ul", { classe: "lista" });
  const blocoProntas = el("section", {}, el("h2", {}, "Já viraram reel"), prontas);
  const vazio = el("p", { classe: "vazio" }, "A lista está vazia. Anote a primeira ideia.");

  function editar(ideia) {
    const { titulo, detalhes, nos } = campos(ideia);
    const fechar = () => { editando = null; pintar(ideia.id, "Editar"); };
    setTimeout(() => titulo.focus());
    return el("form", { classe: "campos", aoSubmit: async (e) => {
      e.preventDefault();
      if (!titulo.value.trim()) return titulo.focus();
      if (!(await umaVez(e.target, () => dados.editarIdeia(ideia.id, titulo.value.trim(), detalhes.value.trim())))) return;
      fechar();
      recado("Ideia salva.");
    } }, ...nos, el("div", { classe: "acoes" }, el("button", { type: "submit" }, "Salvar"), botao("Desistir", fechar, "leve")));
  }

  async function apagar(ideia) {
    if (!(await confirmar("Apagar esta ideia?", `“${ideia.titulo}” sai da lista. Não dá para desfazer.`, "Apagar"))) return;
    if (!(await tentar(() => dados.apagarIdeia(ideia.id)))) return;
    pintar();
    recado("Ideia apagada.");
  }

  async function devolver(ideia) {
    if (!(await confirmar("Devolver para a lista?", `“${ideia.titulo}” volta para a lista de espera. O que já foi feito deste reel continua na Mini fábrica, no PC de casa.`, "Devolver"))) return;
    if (await tentar(() => dados.devolverIdeia(ideia.id))) pintar();
  }

  async function mover(ideia, passo, nome) {
    if (movendo) return; // dois cliques rápidos: o segundo espera o primeiro terminar
    movendo = true;
    const deu = await tentar(() => dados.moverIdeia(ideia.id, passo));
    movendo = false;
    if (deu) pintar(ideia.id, nome);
  }

  function pintar(focar, nome) {
    const todas = dados.ideias();
    pintado = JSON.stringify(todas);
    const ativas = todas.filter((i) => i.estado !== "pronta");
    const naLista = ativas.filter((i) => i.estado === "lista");
    lista.replaceChildren(...ativas.map((ideia) => {
      const lugar = naLista.indexOf(ideia);
      const fazendo = ideia.estado === "fazendo";
      return el("li", { classe: fazendo ? "fazendo" : lugar === 0 ? "proxima" : "", "data-id": ideia.id },
        editando === ideia.id ? editar(ideia) : [
          el("div", { classe: "conteudo" },
            fazendo ? el("p", { classe: "situacao" }, "O Claude está fazendo") : lugar === 0 && el("p", { classe: "situacao" }, "Próxima"),
            el("strong", {}, ideia.titulo),
            ideia.detalhes && el("p", {}, ideia.detalhes)),
          fazendo ? el("div", { classe: "acoes" }, botao("Devolver para a lista", () => devolver(ideia), "leve")) : el("div", { classe: "acoes" },
            botao("Subir", () => mover(ideia, -1, "Subir"), "leve", { disabled: lugar === 0 }),
            botao("Descer", () => mover(ideia, 1, "Descer"), "leve", { disabled: lugar === naLista.length - 1 }),
            botao("Editar", () => { editando = ideia.id; pintar(); }, "leve"),
            botao("Apagar", () => apagar(ideia), "leve"))]);
    }));
    lista.hidden = !ativas.length;
    vazio.hidden = !!ativas.length;
    const feitas = todas.filter((i) => i.estado === "pronta");
    prontas.replaceChildren(...feitas.map((i) => el("li", {}, el("a", { classe: "linha", href: i.reel ? `#/reels/${i.reel}` : "#/reels" },
      el("strong", {}, i.titulo), el("span", { classe: "abrir" }, "Assistir")))));
    blocoProntas.hidden = !feitas.length;
    if (focar) {
      const botoes = [...lista.querySelectorAll(`[data-id="${focar}"] button`)].filter((b) => !b.disabled);
      (botoes.find((b) => b.textContent === nome) ?? botoes[0])?.focus();
    }
  }

  const nova = campos();
  tela.append(el("h1", { classe: "titulo" }, "Ideias"), el("div", { classe: "colunas" },
    el("div", {}, lista, vazio, blocoProntas),
    el("aside", {},
      el("form", { classe: "cartao campos", aoSubmit: async (e) => {
        e.preventDefault();
        if (!nova.titulo.value.trim()) return nova.titulo.focus();
        if (!(await umaVez(e.target, () => dados.novaIdeia(nova.titulo.value.trim(), nova.detalhes.value.trim())))) return;
        nova.titulo.value = nova.detalhes.value = "";
        nova.titulo.focus();
        pintar();
        recado("Ideia anotada no fim da lista.");
      } }, el("h2", {}, "Nova ideia"), ...nova.nos, el("button", { type: "submit" }, "Anotar")),
      el("section", { classe: "cartao como" }, el("h3", {}, "Da ideia ao reel"),
        el("p", {}, "O painel guarda as ideias. O reel nasce em casa, com você aprovando cada passo. Na Mini fábrica, diga ao Claude Code:"),
        el("p", { classe: "frase" }, `“${FRASE}”`),
        botao("Copiar a frase", () => copiar(FRASE, "Frase copiada."), "leve")))));
  pintar();
  return () => { // o PC também muda o estado de uma ideia, mas nada se mexe enquanto a pessoa usa a lista
    if (editando === null && !movendo && !lista.contains(document.activeElement) && JSON.stringify(dados.ideias()) !== pintado) pintar();
  };
}

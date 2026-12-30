// Peça: FRONT. Tela 2: início. Como está o PC, o que está andando e o que ficou pronto.

import dados from "../dados.js";
import { atualizarLista, avisoDoPC, duracao, el, espaco, quando } from "../pecas.js";
import { linhaDoPedido, pedidosAbertos } from "./transcricoes.js";

function resultado(item) {
  return el("li", {}, el("a", { classe: "resultado", href: item.link },
    item.capa ? el("img", { src: item.capa, alt: "", width: 54, height: 96 }) : el("span", { classe: "folha", "aria-hidden": true }),
    el("span", {}, el("strong", {}, item.titulo), el("small", {}, `${item.tipo} | ${duracao(item.duracao)} | ${quando(item.criado)}`))));
}

export default function inicio(tela) {
  const pc = el("section", { classe: "cartao estado-pc" });
  const andando = el("ul", { classe: "lista" });
  const semNada = el("p", { classe: "vazio" }, "Nenhum pedido em andamento.");
  const prontos = el("ul", { classe: "resultados" });
  const semProntos = el("p", { classe: "vazio" }, "O que ficar pronto aparece aqui.");
  const proxima = el("section", { classe: "cartao" });
  const usado = el("section", { classe: "cartao" });

  function pintar() {
    const { ligado, visto } = dados.computador();
    const esperando = pedidosAbertos().filter((p) => p.estado === "esperando").length;
    pc.className = `cartao estado-pc ${ligado ? "ligado" : "desligado"}`;
    pc.replaceChildren(
      el("h2", {}, ligado ? "O PC de casa está ligado" : "O PC de casa está desligado"),
      el("p", {}, ligado ? "Ele busca os pedidos sozinho, um por vez."
        : `${visto ? `Último sinal: ${quando(visto)}.` : "Ele ainda não se ligou a este painel."} ${esperando ? "Os pedidos esperam" : "Pode pedir mesmo assim: o pedido espera"} até o programa do painel ser aberto nele.`),
      ...avisoDoPC(dados.computador()));

    const pedidos = pedidosAbertos();
    atualizarLista(andando, pedidos, linhaDoPedido);
    andando.hidden = !pedidos.length;
    semNada.hidden = !!pedidos.length;

    const resultados = [
      ...dados.transcricoes().map((t) => ({ id: `t${t.id}`, tipo: "Transcrição", titulo: t.nome, duracao: t.duracao, criado: t.criado, link: `#/transcricoes/${t.id}` })),
      ...dados.reels().map((r) => ({ id: `r${r.id}`, tipo: "Reel", titulo: r.titulo, duracao: r.duracao, criado: r.criado, capa: r.capa, link: `#/reels/${r.id}` })),
    ].sort((a, b) => b.criado - a.criado).slice(0, 4);
    atualizarLista(prontos, resultados, resultado);
    semProntos.hidden = !!resultados.length;

    const ideia = dados.ideias().find((i) => i.estado === "lista");
    proxima.replaceChildren(el("h3", {}, "Próxima ideia de reel"),
      el("p", { classe: "destaque" }, ideia ? ideia.titulo : "A lista está vazia."),
      el("a", { href: "#/ideias" }, ideia ? "Ver as ideias" : "Anotar uma ideia"));
    usado.replaceChildren(el("h3", {}, "Espaço"), espaco(dados.espaco()));
  }

  tela.append(pc, el("div", { classe: "colunas" },
    el("div", {},
      el("section", {}, el("div", { classe: "cabeca" }, el("h2", {}, "Em andamento"), el("a", { classe: "botao", href: "#/transcricoes" }, "Nova transcrição")), andando, semNada),
      el("section", {}, el("h2", {}, "Últimos resultados"), prontos, semProntos)),
    el("aside", {}, proxima, usado)));
  pintar();
  return pintar;
}

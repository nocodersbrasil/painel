// Peça: FRONT. Tela 4: reels prontos. Assistir, baixar e escolher o que sai daqui.

import dados from "../dados.js";
import { atualizarLista, avisoDoPC, botao, busca, confirmar, duracao, el, espaco, janela, quando, recado, tamanho, tentar } from "../pecas.js";

const nomeDoArquivo = (titulo) => `${titulo.replace(/[\\/:*?"<>|]/g, "").trim() || "reel"}.mp4`;

async function assistir(reel) {
  let links;
  if (!(await tentar(async () => { links = await dados.abrirReel(reel.id, nomeDoArquivo(reel.titulo)); }))) return;
  const video = el("video", { src: links.ver, poster: reel.capa, controls: true, playsinline: true, preload: "metadata" });
  const apagar = async () => {
    if (!(await confirmar("Apagar este reel do painel?", `“${reel.titulo}” sai daqui e libera ${tamanho(reel.tamanho)}. O original continua no PC de casa.`, "Apagar do painel"))) return;
    if (!(await tentar(() => dados.apagarReel(reel.id)))) return;
    caixa.close();
    recado("Reel apagado do painel.");
  };
  const caixa = janela("cinema", video, el("div", {},
    el("h2", {}, reel.titulo),
    el("p", { classe: "suave" }, `${duracao(reel.duracao)} | ${tamanho(reel.tamanho)} | ${quando(reel.criado)}`),
    el("p", {}, "Esta é uma cópia leve. O vídeo original, em qualidade cheia, está no PC de casa."),
    el("div", { classe: "acoes" },
      el("a", { classe: "botao", href: links.baixar, download: nomeDoArquivo(reel.titulo) }, "Baixar"),
      botao("Apagar", apagar, "leve"),
      botao("Fechar", () => caixa.close(), "leve"))));
  caixa.addEventListener("close", () => {
    video.pause();
    if (/^#\/reels\/./.test(location.hash)) history.replaceState(null, "", "#/reels");
  });
}

export default function reels(tela, codigo) {
  const grade = el("ul", { classe: "grade" });
  const usado = el("div", {}), aviso = el("div", { classe: "avisos" });
  const vazio = el("p", { classe: "vazio", role: "status" });
  const procura = busca("Buscar pelo título", () => pintar());
  function pintar() {
    const achados = dados.reels().filter((reel) => procura.serve(reel.titulo));
    atualizarLista(grade, achados, (reel) => el("li", {}, el("button", { type: "button", classe: "reel", aoClick: () => assistir(reel) },
      el("span", { classe: "capa" }, el("img", { src: reel.capa, alt: "", width: 360, height: 640 }), el("span", { classe: "tempo" }, duracao(reel.duracao))),
      el("strong", {}, reel.titulo), el("small", {}, `${quando(reel.criado)} | ${tamanho(reel.tamanho)}`))));
    vazio.hidden = !!achados.length;
    vazio.textContent = dados.reels().length ? `Nenhum reel com “${procura.texto()}” no título.`
      : "Nenhum reel aqui ainda. Em casa, peça ao Claude Code: “faz o próximo reel da lista”.";
    procura.campo.hidden = !dados.reels().length;
    usado.replaceChildren(espaco(dados.espaco()));
    aviso.replaceChildren(...avisoDoPC(dados.computador()));
  }
  tela.append(el("div", { classe: "cabeca titulo" }, el("h1", {}, "Reels"), usado), aviso, procura.campo, grade, vazio);
  pintar();
  const pedido = dados.reels().find((reel) => String(reel.id) === codigo);
  if (pedido) assistir(pedido);
  return pintar;
}

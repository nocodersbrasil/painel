// Peça: FRONT. Tela 3: transcrições. Enviar, acompanhar e ler.

import dados from "../dados.js";
import { atualizarLista, baixarTexto, botao, busca, confirmar, copiar, duracao, el, quando, recado, tamanho, tentar } from "../pecas.js";

const LIMITE = 50_000_000; // o limite do plano gratuito, na conta mais segura
const ACEITOS = ["mp3", "wav", "m4a", "aac", "ogg", "opus", "flac", "wma", "mp4", "mov", "mkv", "avi", "webm"];
const QUALIDADES = { rapida: "Rápida", melhor: "Melhor" };

const ESTADOS = {
  enviando: (p) => `Enviando, ${p.porcento}%`,
  esperando: (p) => (p.pcLigado ? "Esperando a vez" : "Esperando o PC ligar"),
  fazendo: (p) => (p.pcLigado ? `Fazendo, ${p.porcento}%` : `Parou em ${p.porcento}%, esperando o PC`),
  pronto: () => "Pronto",
  erro: () => "Não deu certo",
  cancelado: () => "Cancelado",
};

/** O aviso para a pessoa, ou null se o arquivo puder ser enviado. */
export function conferir(arquivo) {
  if (!ACEITOS.includes(arquivo.name.split(".").pop().toLowerCase()))
    return "Este tipo de arquivo não é aceito. Use um áudio MP3, WAV, M4A, AAC, OGG, OPUS, FLAC ou WMA, ou um vídeo MP4, MOV, MKV, AVI ou WEBM.";
  if (!arquivo.size) return "Este arquivo está vazio. Talvez a cópia dele não tenha terminado. Confira e escolha outro.";
  if (arquivo.size > LIMITE)
    return `Este arquivo tem ${tamanho(arquivo.size)} e o limite aqui é 50 MB. Nada foi enviado. No PC de casa, abra o Transcritor e use o arquivo direto nele: lá cabe até 4 GB.`;
  return null;
}

/** Os pedidos que ainda pedem atenção: enviando, esperando, fazendo ou com erro. */
export function pedidosAbertos() {
  const pcLigado = dados.computador().ligado;
  return dados.pedidos().filter((p) => !["pronto", "cancelado"].includes(p.estado)).map((p) => ({ ...p, pcLigado }));
}

export function linhaDoPedido(p) {
  const andando = p.estado === "enviando" || p.estado === "fazendo";
  const situacao = el("p", { classe: "situacao" }, ESTADOS[p.estado](p));
  const barra = andando && el("progress", { max: 100, value: p.porcento, "aria-label": `Andamento de ${p.nome}` });
  const linha = el("li", { classe: `pedido ${p.estado}` },
    el("div", {},
      el("strong", {}, p.nome),
      el("small", {}, `${QUALIDADES[p.qualidade]} | ${tamanho(p.tamanho)} | ${quando(p.criado)}`)),
    situacao, barra,
    p.aviso && el("p", { classe: "motivo" }, p.aviso),
    p.estado === "erro" && el("p", { classe: "motivo" }, p.mensagem),
    p.estado === "erro" && el("div", { classe: "acoes" },
      p.arquivo !== null && botao("Tentar de novo", () => tentar(() => dados.tentarDeNovo(p.id))),
      botao(p.arquivo === null ? "Tirar da lista" : "Desistir e apagar o arquivo", () => tentar(() => dados.cancelar(p.id)), "leve")),
    ["enviando", "esperando"].includes(p.estado) && el("div", { classe: "acoes" }, botao("Cancelar", () => tentar(() => dados.cancelar(p.id)), "leve")));
  // Só o andamento mudou: mexe nele e deixa os botões quietos, para o clique não se perder.
  linha.retocar = (novo) => {
    if (JSON.stringify({ ...novo, porcento: 0 }) !== JSON.stringify({ ...p, porcento: 0 })) return false;
    situacao.textContent = ESTADOS[novo.estado](novo);
    if (barra) barra.value = novo.porcento;
    return true;
  };
  return linha;
}

function linhaPronta(t) {
  return el("li", {}, el("a", { classe: "linha", href: `#/transcricoes/${t.id}` },
    el("span", {}, el("strong", {}, t.nome), el("small", {}, `${QUALIDADES[t.qualidade]} | ${duracao(t.duracao)} | ${quando(t.criado)}`)),
    el("span", { classe: "abrir" }, "Ler")));
}

async function leitura(tela, codigo) {
  let t;
  const abrindo = el("p", { classe: "vazio" }, "Abrindo...");
  tela.append(abrindo);
  const deu = await tentar(async () => { t = await dados.lerTranscricao(codigo); });
  if (!abrindo.isConnected) return; // a pessoa já foi para outra tela
  abrindo.remove();
  const voltar = el("a", { classe: "voltar", href: "#/transcricoes" }, "Voltar para as transcrições");
  if (!t) {
    tela.append(voltar, el("p", { classe: "vazio" }, !deu ? "Não consegui abrir esta transcrição. Confira a internet e recarregue a página." : "Esta transcrição não está mais no painel. Se ela já existiu, o texto continua no Transcritor, no PC de casa."));
    return;
  }
  const nome = t.nome.replace(/\.[^.]+$/, "");
  const texto = t.paragrafos.join("\r\n\r\n");
  const apagar = async () => {
    if (!(await confirmar("Apagar esta transcrição?", `“${t.nome}” sai do painel. O texto continua no Transcritor, no PC de casa.`, "Apagar do painel"))) return;
    if (!(await tentar(() => dados.apagarTranscricao(t.id)))) return;
    location.hash = "#/transcricoes";
    recado("Transcrição apagada do painel.");
  };
  tela.append(voltar,
    el("div", { classe: "titulo" }, el("h1", {}, t.nome), el("p", { classe: "suave" }, `${QUALIDADES[t.qualidade]} | ${duracao(t.duracao)} | ${quando(t.criado)}`)),
    el("div", { classe: "acoes" },
      botao("Copiar o texto", () => copiar(texto, "Texto copiado.")),
      botao("Baixar texto", () => baixarTexto(`${nome}.txt`, `\ufeff${texto}`), "leve"),
      botao("Baixar legenda", () => baixarTexto(`${nome}.srt`, t.legenda), "leve"),
      botao("Apagar", apagar, "leve")),
    el("article", { classe: "cartao texto" }, t.paragrafos.map((p) => el("p", {}, p))));
}

export default function transcricoes(tela, codigo) {
  if (codigo) return void leitura(tela, codigo);
  let arquivo = null;
  const escolher = el("input", { type: "file", id: "arquivo", classe: "escondido", accept: ACEITOS.map((a) => `.${a}`).join(","), aoChange: () => receber(escolher.files[0]) });
  const nome = el("strong", {});
  const detalhe = el("span", {});
  const aviso = el("p", { classe: "aviso erro", role: "alert", hidden: true });
  const enviar = botao("Enviar para o PC", mandar, "", { disabled: true });
  const area = el("label", { classe: "soltar", for: "arquivo",
    aoDragover: (e) => { e.preventDefault(); area.classList.add("por-cima"); },
    aoDragleave: () => area.classList.remove("por-cima"),
    aoDrop: (e) => { e.preventDefault(); area.classList.remove("por-cima"); receber(e.dataTransfer.files[0], e.dataTransfer.files.length); },
  }, escolher, nome, detalhe);
  const qualidade = (valor, titulo, explica, marcada) => el("label", { classe: "opcao" },
    el("input", { type: "radio", name: "qualidade", value: valor, checked: marcada }), el("span", {}, el("strong", {}, titulo), explica));

  function receber(novo, quantos = 1) {
    escolher.value = "";
    if (!novo) return;
    const problema = quantos > 1 ? "Envie um arquivo por vez. Os próximos ficam na fila." : conferir(novo);
    arquivo = problema ? null : novo;
    aviso.textContent = problema ?? "";
    pintarEscolha();
  }
  function pintarEscolha() {
    aviso.hidden = !aviso.textContent;
    nome.textContent = arquivo ? arquivo.name : "Solte aqui um áudio ou vídeo";
    detalhe.textContent = arquivo ? `${tamanho(arquivo.size)}. Clique para trocar.` : "ou clique para escolher. Até 50 MB.";
    area.classList.toggle("escolhido", !!arquivo);
    enviar.disabled = !arquivo;
  }
  async function mandar() {
    const escolhido = arquivo;
    enviar.disabled = true;
    const deu = await tentar(() => dados.enviar(escolhido, formulario.querySelector("input[name=qualidade]:checked").value));
    if (deu) recado("Pedido criado. Deixe esta página aberta até o envio terminar.");
    if (deu && arquivo === escolhido) arquivo = null;
    pintarEscolha();
  }

  const formulario = el("section", { classe: "cartao envio" }, el("h2", {}, "Nova transcrição"), aviso, area,
    el("fieldset", {}, el("legend", {}, "Qualidade"),
      qualidade("rapida", "Rápida", "Termina antes. Boa para fala clara.", true),
      qualidade("melhor", "Melhor", "Demora mais e erra menos.", false)),
    el("div", { classe: "rodape-envio" },
      el("p", { classe: "nota" }, "O arquivo é apagado da internet quando o texto fica pronto. Se der erro, ele fica até você tentar de novo ou desistir, por no máximo 7 dias. Essa limpeza dos 7 dias só roda com este painel aberto ou com o PC de casa ligado: se os dois estiverem fechados, ela acontece assim que um deles abrir. O seu original não é tocado."), enviar));
  const andando = el("ul", { classe: "lista" });
  const blocoAndando = el("section", {}, el("h2", {}, "Em andamento"), andando);
  const prontas = el("ul", { classe: "lista" });
  const vazio = el("p", { classe: "vazio", role: "status" });
  const procura = busca("Buscar pelo nome", () => pintar());

  function pintar() {
    const pedidos = pedidosAbertos();
    atualizarLista(andando, pedidos, linhaDoPedido);
    blocoAndando.hidden = !pedidos.length;
    const achadas = dados.transcricoes().filter((t) => procura.serve(t.nome));
    atualizarLista(prontas, achadas, linhaPronta);
    prontas.hidden = !achadas.length;
    vazio.hidden = !prontas.hidden;
    vazio.textContent = dados.transcricoes().length ? `Nenhuma transcrição com “${procura.texto()}” no nome.` : "Nenhuma transcrição pronta ainda.";
    procura.campo.hidden = !dados.transcricoes().length;
  }
  tela.append(el("h1", { classe: "titulo" }, "Transcrições"), el("div", { classe: "colunas metade" }, formulario,
    el("div", {}, blocoAndando, el("section", {}, el("h2", {}, "Prontas"), procura.campo, prontas, vazio))));
  pintarEscolha();
  pintar();
  return pintar;
}

// Peça: FRONT. Dados de exemplo, todos inventados, para ver as telas sem conta em lugar nenhum.
// Nada é enviado nem salvo: os arquivos escolhidos não são lidos, e recarregar a página volta ao começo.
// Para ver o painel com o PC desligado, abra o endereço com ?pc=desligado no fim.

const MINUTO = 60_000, HORA = 60 * MINUTO, DIA = 24 * HORA;
const agora = Date.now();
const ligado = new URLSearchParams(location.search).get("pc") !== "desligado";
const CHAVE = "painel-exemplo-entrou";
const TEXTO = [
  "Este é um texto de exemplo. Quando o painel estiver ligado ao PC de casa, aqui aparece o que foi falado no seu arquivo.",
  "Cada pausa mais longa da fala começa um parágrafo novo, do mesmo jeito que o Transcritor já faz.",
];
const LEGENDA = "1\r\n00:00:00,000 --> 00:00:03,200\r\nEste é um texto de exemplo.\r\n";

let numero = 100;
let avisar = () => {};
const pedidos = [
  { id: 1, nome: "entrevista com a padeira.mp3", qualidade: "melhor", tamanho: 31_400_000, estado: ligado ? "fazendo" : "esperando", porcento: ligado ? 62 : 0, criado: agora - 18 * MINUTO },
  { id: 2, nome: "aula de violão 3.m4a", qualidade: "rapida", tamanho: 12_800_000, estado: "esperando", porcento: 0, criado: agora - 6 * MINUTO },
  { id: 3, nome: "passeio no parque.mp4", qualidade: "rapida", tamanho: 44_100_000, estado: "erro", porcento: 0, criado: agora - 3 * HORA,
    mensagem: "A transcrição parou antes do fim. Feche outros programas no PC de casa, para liberar memória, e tente de novo." },
];
let transcricoes = [
  { id: 11, nome: "receita de pão da vizinha.m4a", qualidade: "melhor", duracao: 412, criado: agora - 5 * HORA, legenda: LEGENDA, paragrafos: [
    "Olha, o segredo do pão não está na farinha, está na paciência. Todo mundo quer sovar dez minutos e já colocar no forno.",
    "Eu misturo a água morna com o fermento e espero fazer espuma. Se não fez espuma, nem continua: o fermento está velho.",
    "Depois eu sovo até a massa desgrudar da mão, cubro com um pano e vou cuidar da vida. Uma hora, uma hora e meia. Quando dobrou de tamanho, está pronta para virar pão.",
    "E tem uma coisa que ninguém fala: forno bem quente no começo. É isso que deixa a casca estalando."] },
  { id: 12, nome: "ideias para o jardim.mp3", qualidade: "rapida", duracao: 187, criado: agora - DIA - 2 * HORA, legenda: LEGENDA, paragrafos: TEXTO },
  { id: 13, nome: "reunião do clube de leitura.mp4", qualidade: "melhor", duracao: 3124, criado: agora - 4 * DIA, legenda: LEGENDA, paragrafos: TEXTO },
];
const reel = (id, titulo, arquivo, tamanho, idade) => ({ id, titulo, duracao: 6, tamanho, criado: agora - idade,
  capa: `exemplo/${arquivo}.jpg`, video: `exemplo/${arquivo}.mp4` });
let reels = [
  reel(21, "Por que a lua muda de forma", "lua", 5_200_000, 2 * HORA),
  reel(22, "Um barco de papel em seis dobras", "barco", 4_600_000, DIA + HORA),
  reel(23, "Manjericão que não murcha", "broto", 6_100_000, 3 * DIA),
  reel(24, "Café coado que não amarga", "cafe", 4_900_000, 9 * DIA),
];
let ideias = [
  { id: 31, titulo: "Como tirar etiqueta de vidro sem riscar", detalhes: "Mostrar com óleo de cozinha. Dizer quanto tempo esperar.", estado: "fazendo" },
  { id: 32, titulo: "Por que o gelo boia", detalhes: "Começar com um copo cheio até a borda e perguntar se vai transbordar.", estado: "lista" },
  { id: 33, titulo: "Três nós que resolvem quase tudo", detalhes: "", estado: "lista" },
  { id: 34, titulo: "O jeito certo de guardar batata", detalhes: "Longe da cebola. Confirmar o motivo antes de falar.", estado: "lista" },
  { id: 35, titulo: "Por que a lua muda de forma", detalhes: "", estado: "pronta", reel: 21 },
];

// O andamento de mentira: envia, espera a vez e faz, um pedido por vez.
setInterval(() => {
  const enviando = pedidos.find((p) => p.estado === "enviando");
  const fazendo = pedidos.find((p) => p.estado === "fazendo");
  if (enviando) {
    enviando.porcento = Math.min(100, enviando.porcento + 20);
    if (enviando.porcento === 100) Object.assign(enviando, { estado: "esperando", porcento: 0 });
  }
  if (fazendo) {
    fazendo.porcento += 1;
    if (fazendo.porcento >= 100) {
      fazendo.estado = "pronto";
      transcricoes = [{ id: ++numero, nome: fazendo.nome, qualidade: fazendo.qualidade, duracao: 240, criado: Date.now(), legenda: LEGENDA, paragrafos: TEXTO }, ...transcricoes];
    }
  } else if (ligado) {
    const proximo = pedidos.find((p) => p.estado === "esperando");
    if (proximo) proximo.estado = "fazendo";
  }
  if (enviando || fazendo) avisar();
}, 1000);

const achar = (lista, id) => lista.find((item) => item.id === id);

export default {
  exemplo: true,
  aoMudar: (funcao) => { avisar = funcao; },

  entrou: () => sessionStorage.getItem(CHAVE) === "sim",
  async entrar() {
    sessionStorage.setItem(CHAVE, "sim");
    return null; // sem problema
  },
  sair: () => sessionStorage.removeItem(CHAVE),
  aoCair() {},
  chegar: async () => null,
  trocando: () => false,
  esqueci: async () => null,
  carregar: async () => {},

  computador: () => ({ ligado, recado: null, visto: ligado ? Date.now() : agora - 11 * HORA }),
  espaco: () => ({ usado: 191_000_000 + reels.reduce((soma, r) => soma + r.tamanho, 0), limite: 1_000_000_000 }),

  pedidos: () => pedidos,
  enviando: () => 0, // aqui nada sobe de verdade: pode sair sem perguntar
  enviar(arquivo, qualidade) {
    pedidos.push({ id: ++numero, nome: arquivo.name, qualidade, tamanho: arquivo.size, estado: "enviando", porcento: 0, criado: Date.now() });
    avisar();
  },
  tentarDeNovo(id) {
    Object.assign(achar(pedidos, id), { estado: "esperando", porcento: 0, mensagem: undefined });
    avisar();
  },
  cancelar(id) {
    achar(pedidos, id).estado = "cancelado";
    avisar();
  },

  transcricoes: () => transcricoes,
  lerTranscricao: async (id) => transcricoes.find((t) => String(t.id) === id),
  apagarTranscricao(id) { transcricoes = transcricoes.filter((t) => t.id !== id); },

  reels: () => reels,
  abrirReel: async (id) => ({ ver: achar(reels, id).video, baixar: achar(reels, id).video }),
  apagarReel(id) {
    reels = reels.filter((r) => r.id !== id);
    avisar();
  },

  ideias: () => ideias,
  novaIdeia(titulo, detalhes) { ideias = [...ideias, { id: ++numero, titulo, detalhes, estado: "lista" }]; },
  editarIdeia(id, titulo, detalhes) { Object.assign(achar(ideias, id), { titulo, detalhes }); },
  apagarIdeia(id) { ideias = ideias.filter((i) => i.id !== id); },
  devolverIdeia(id) { achar(ideias, id).estado = "lista"; },
  moverIdeia(id, passo) {
    const lista = ideias.filter((i) => i.estado === "lista");
    const vizinha = lista[lista.indexOf(achar(lista, id)) + passo];
    if (!vizinha) return;
    const [a, b] = [ideias.indexOf(achar(ideias, id)), ideias.indexOf(vizinha)];
    [ideias[a], ideias[b]] = [ideias[b], ideias[a]];
  },
};

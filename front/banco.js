// Peça: FRONT. Os dados de verdade, no Supabase do aluno. As telas não sabem se é este ou o de exemplo.

import { criarEnvios } from "./envio.js";
import { explicar, servico } from "./servico.js";
import { criarSessao } from "./sessao.js";
import { tamanho } from "./pecas.js";

const LIMITE = 1_000_000_000, SETE_DIAS = 7 * 86_400_000, HORA = 3_600_000;
const ONDE = { pedidos: "criado.asc", transcricoes: "criado.desc", reels: "criado.desc", ideias: "ordem.asc,criado.asc", computador: "id.asc" };
const COLUNAS = { transcricoes: "id,nome,qualidade,duracao,criado" }; // o texto só vem quando alguém abre para ler

export default function banco(config) {
  const sessao = criarSessao(servico(config));
  const vazio = () => ({ pedidos: [], transcricoes: [], reels: [], ideias: [], computador: [] });
  const links = new Map(); // links temporários das capas, para não pedir de novo a cada volta
  let tudo = vazio(), avisar = () => {}, mudancas = 0;

  async function pedir(caminho, dados) {
    const resposta = await sessao.pedir(caminho, dados);
    if (!resposta.ok) throw new Error(explicar(resposta));
    return resposta.corpo;
  }
  async function tabela(caminho, metodo = "GET", corpo) {
    if (metodo !== "GET") mudancas++;
    return pedir(`/rest/v1/${caminho}`, { metodo, corpo, cabecalhos: { Prefer: "return=representation" } });
  }
  const apagarArquivos = (deposito, nomes) => pedir(`/storage/v1/object/${deposito}`, { metodo: "DELETE", corpo: { prefixes: nomes } });
  const envios = criarEnvios({ config, sessao, pedir, tabela, avisar: () => avisar(), apagarArquivo: (nome) => apagarArquivos("envios", [nome]) });
  const achar = (lista, id) => tudo[lista].find((item) => String(item.id) === String(id));
  const arrumar = (item) => ({ ...item, criado: Date.parse(item.criado), ...(item.errou && { errou: Date.parse(item.errou) }) });

  async function linkar(nomes, baixarComo) {
    const corpo = await pedir("/storage/v1/object/sign/reels", { metodo: "POST", corpo: { expiresIn: HORA / 1000, paths: nomes } });
    return corpo.map((item) => item.signedURL && `${config.endereco}/storage/v1${item.signedURL}${baixarComo ? `&download=${encodeURIComponent(baixarComo)}` : ""}`);
  }
  async function porCapas(reels) {
    const faltam = reels.map((r) => r.capa).filter((nome) => !(links.get(nome)?.vence > Date.now() + 5 * 60_000));
    if (faltam.length) (await linkar(faltam)).forEach((link, n) => link && links.set(faltam[n], { link, vence: Date.now() + HORA }));
    return reels.map((r) => ({ ...r, arquivos: [r.capa, r.video], capa: links.get(r.capa)?.link, video: undefined }));
  }

  /** O arquivo de um pedido com erro fica no máximo 7 dias. Roda sempre que o painel busca os dados. */
  async function limparVencidos() {
    for (const p of tudo.pedidos.filter((p) => p.estado === "erro" && p.arquivo && Date.now() - p.errou > SETE_DIAS)) {
      await apagarArquivos("envios", [p.arquivo]);
      Object.assign(p, { arquivo: null, mensagem: "Passaram 7 dias e o arquivo foi apagado da internet. Se ainda precisar, envie de novo." });
      await tabela(`pedidos?id=eq.${p.id}`, "PATCH", { arquivo: null, mensagem: p.mensagem });
    }
  }

  async function carregar() {
    const nomes = Object.keys(ONDE), antes = mudancas;
    const listas = await Promise.all(nomes.map((nome) => tabela(
      `${nome}?select=${COLUNAS[nome] ?? "*"}&order=${ONDE[nome]}${nome === "pedidos" ? "&estado=not.in.(pronto,cancelado)" : ""}`)));
    const novo = Object.fromEntries(nomes.map((nome, n) => [nome, listas[n].map(arrumar)]));
    novo.reels = await porCapas(novo.reels);
    if (!sessao.entrou() || mudancas !== antes) return; // a pessoa mudou algo enquanto isso: esta resposta já está velha
    tudo = novo;
    avisar();
    try { // sem internet no meio: tenta na próxima vez
      await limparVencidos();
      if (await envios.arrumar(tudo.pedidos)) return void carregar();
      await envios.varrer();
    } catch { /* fica para a próxima */ }
    avisar();
  }

  let voltas = 0;
  const espiar = () => sessao.entrou() && !document.hidden && carregar().catch(() => {});
  setInterval(() => { // com pedido andando, olha de 10 em 10 segundos; parado, de 30 em 30
    if (tudo.pedidos.some((p) => p.estado === "esperando" || p.estado === "fazendo") || ++voltas % 3 === 0) espiar();
  }, 10_000);
  document.addEventListener("visibilitychange", espiar);

  return {
    exemplo: false,
    aoMudar: (funcao) => { avisar = funcao; },
    aoCair: (funcao) => sessao.aoCair((motivo) => { envios.pararTodos(); tudo = vazio(); funcao(motivo); }),
    carregar,

    entrou: sessao.entrou, entrar: sessao.entrar, chegar: sessao.chegar, esqueci: sessao.esqueci,
    trocando: sessao.trocando, trocarSenha: sessao.trocarSenha,
    async sair() {
      for (const id of envios.quais()) await this.cancelar(id).catch(() => {});
      tudo = vazio();
      links.clear();
      return sessao.sair();
    },

    computador() {
      const visto = tudo.computador[0] && Date.parse(tudo.computador[0].visto);
      return { ligado: !!visto && Date.now() - visto < 90_000, visto, recado: tudo.computador[0]?.recado };
    },
    espaco: () => ({ limite: LIMITE, usado: tudo.reels.reduce((soma, r) => soma + r.tamanho, 0) + tudo.pedidos.reduce((soma, p) => soma + (p.arquivo ? p.tamanho : 0), 0) }),

    pedidos: () => envios.juntar(tudo.pedidos),
    enviando: () => envios.quais().length,
    async enviar(arquivo, qualidade) {
      const { usado, limite } = this.espaco();
      if (usado + arquivo.size > limite) throw new Error(`Não cabe: o painel guarda até ${tamanho(limite)} na internet. Apague reels que já estão no PC e envie de novo.`);
      const novo = await envios.comecar(arquivo, qualidade, () => carregar().catch(() => {}));
      if (!achar("pedidos", novo.id)) tudo.pedidos.push(novo);
      avisar();
    },
    async tentarDeNovo(id) {
      const [novo] = await tabela(`pedidos?id=eq.${id}&estado=eq.erro&arquivo=not.is.null`, "PATCH", { estado: "esperando", porcento: 0, mensagem: null });
      if (novo) Object.assign(achar("pedidos", id), arrumar(novo));
      avisar();
    },
    async cancelar(id) {
      await envios.parar(id);
      const { arquivo } = achar("pedidos", id);
      // Primeiro o pedido, depois o arquivo: assim o PC não começa algo que está sendo apagado.
      const [novo] = await tabela(`pedidos?id=eq.${id}&estado=in.(erro,esperando,enviando)`, "PATCH", { estado: "cancelado" });
      if (novo && arquivo) {
        await apagarArquivos("envios", [arquivo]);
        await tabela(`pedidos?id=eq.${id}`, "PATCH", { arquivo: null });
      }
      await carregar();
    },

    transcricoes: () => tudo.transcricoes,
    lerTranscricao: async (id) => (/^[0-9a-f-]{36}$/.test(id) ? (await tabela(`transcricoes?id=eq.${id}&select=*`)).map(arrumar)[0] : undefined),
    async apagarTranscricao(id) {
      await tabela(`transcricoes?id=eq.${id}`, "DELETE");
      tudo.transcricoes = tudo.transcricoes.filter((t) => t.id !== id);
    },

    reels: () => tudo.reels,
    async abrirReel(id, nome) {
      const [, video] = achar("reels", id).arquivos;
      const [[ver], [baixar]] = await Promise.all([linkar([video]), linkar([video], nome)]);
      if (!ver) throw new Error("O arquivo deste reel não está mais na internet. O original continua no PC de casa.");
      return { ver, baixar };
    },
    async apagarReel(id) {
      await apagarArquivos("reels", achar("reels", id).arquivos);
      await tabela(`reels?id=eq.${id}`, "DELETE");
      tudo.reels = tudo.reels.filter((r) => r.id !== id);
      avisar();
    },

    ideias: () => tudo.ideias,
    async novaIdeia(titulo, detalhes) { tudo.ideias.push(...(await tabela("ideias", "POST", { titulo, detalhes })).map(arrumar)); },
    async editarIdeia(id, titulo, detalhes) {
      const [nova] = await tabela(`ideias?id=eq.${id}`, "PATCH", { titulo, detalhes });
      if (!nova) throw new Error("Esta ideia não está mais na lista. Recarregue a página.");
      Object.assign(achar("ideias", id), arrumar(nova));
    },
    async apagarIdeia(id) {
      await tabela(`ideias?id=eq.${id}`, "DELETE");
      tudo.ideias = tudo.ideias.filter((i) => i.id !== id);
    },
    /** Para a ideia que o Claude começou e ninguém vai terminar. */
    async devolverIdeia(id) {
      const [nova] = await tabela(`ideias?id=eq.${id}&estado=eq.fazendo`, "PATCH", { estado: "lista" });
      if (nova) Object.assign(achar("ideias", id), arrumar(nova));
    },
    async moverIdeia(id, passo) {
      const lista = tudo.ideias.filter((i) => i.estado === "lista");
      const lugar = lista.indexOf(achar("ideias", id)), vizinha = lista[lugar + passo], depois = lista[lugar + 2 * passo];
      if (!vizinha) return;
      // A ideia ganha um lugar no meio das duas vizinhas novas: uma mudança só, que não se perde pela metade.
      const ordem = depois ? (vizinha.ordem + depois.ordem) / 2 : vizinha.ordem + passo;
      await tabela(`ideias?id=eq.${id}`, "PATCH", { ordem });
      achar("ideias", id).ordem = ordem;
      tudo.ideias.sort((a, b) => a.ordem - b.ordem || a.criado - b.criado);
    },
  };
}

// Peça: FRONT. Leva o arquivo do navegador até o depósito "envios" e não deixa sobra na internet.
// O arquivo sobe inteiro ou não existe lá: se a internet cair no meio, recomeça sozinho.

const MEUS = "painel-envios"; // os envios começados neste navegador, para reconhecer o que ficou pela metade
const SEM_ANDAR = 60_000, DUAS_HORAS = 2 * 3_600_000, UMA_HORA = 3_600_000;
const ESPERAS = [3, 10, 30, 60]; // segundos entre uma tentativa e outra; a última se repete
const CAIU = "A internet caiu. Vou continuar tentando sozinho. Deixe esta página aberta.";
const PELA_METADE = "O envio parou antes do fim, e nada ficou na internet. Escolha o arquivo e envie de novo.";

const meus = () => { try { return JSON.parse(localStorage.getItem(MEUS)) ?? []; } catch { return []; } };
const anotar = (id) => localStorage.setItem(MEUS, JSON.stringify([...meus(), id]));

/** Espera alguns segundos, ou menos: volta logo se a internet voltar ou se a pessoa cancelar. */
const esperar = (segundos, sinal) => new Promise((pronto) => {
  const fim = () => { clearTimeout(relogio); removeEventListener("online", fim); sinal.removeEventListener("abort", fim); pronto(); };
  const relogio = setTimeout(fim, segundos * 1000);
  addEventListener("online", fim);
  sinal.addEventListener("abort", fim);
});

/** Um envio. Devolve a resposta do serviço, ou 0 se a internet caiu, parou de andar ou a pessoa cancelou. */
const transmitir = (endereco, chave, token, arquivo, sinal, aoAndar) => new Promise((pronto) => {
  const pedido = new XMLHttpRequest(); // o fetch não conta quanto já foi
  let vigia;
  const andou = () => { clearTimeout(vigia); vigia = setTimeout(() => pedido.abort(), SEM_ANDAR); };
  const parar = () => pedido.abort();
  const fim = (situacao) => { clearTimeout(vigia); sinal.removeEventListener("abort", parar); pronto(situacao); };
  pedido.open("POST", endereco);
  pedido.setRequestHeader("apikey", chave);
  pedido.setRequestHeader("Authorization", `Bearer ${token}`);
  pedido.setRequestHeader("Content-Type", "application/octet-stream");
  pedido.setRequestHeader("x-upsert", "true"); // a segunda tentativa troca a primeira, nunca soma
  pedido.upload.onprogress = (e) => { andou(); aoAndar(Math.floor((e.loaded / e.total) * 100)); };
  pedido.onload = () => fim(pedido.status);
  pedido.onerror = pedido.onabort = () => fim(0);
  sinal.addEventListener("abort", parar);
  andou();
  pedido.send(arquivo);
});

export function criarEnvios({ config, sessao, pedir, tabela, apagarArquivo, avisar }) {
  const andando = new Map(); // id do pedido -> { pedido, controle }
  let faxina = 0;
  const mudarSe = (id, estados, dados) => tabela(`pedidos?id=eq.${id}&estado=in.(${estados})`, "PATCH", dados);
  addEventListener("beforeunload", (e) => andando.size && e.preventDefault()); // o navegador pergunta antes de fechar

  async function levar(pedido, arquivo, sinal) {
    let subiu = false, contado = 0;
    for (let vez = 0; !sinal.aborted; vez++) {
      const token = await sessao.cracha();
      if (!token && !sessao.entrou()) return;
      if (!subiu && token && !sinal.aborted) {
        const situacao = await transmitir(`${config.endereco}/storage/v1/object/envios/${pedido.arquivo}`, config.chave, token, arquivo, sinal, (porcento) => {
          Object.assign(pedido, { porcento, aviso: undefined });
          avisar();
          if (porcento < contado + 10) return;
          contado = porcento; // para quem olha de outro computador
          pedir(`/rest/v1/pedidos?id=eq.${pedido.id}&estado=eq.enviando`, { metodo: "PATCH", corpo: { porcento } }).catch(() => {});
        });
        if (sinal.aborted) return;
        subiu = situacao >= 200 && situacao < 300;
        if ([400, 404, 409, 413, 415].includes(situacao)) { // o serviço recusou: insistir não adianta
          await apagarArquivo(pedido.arquivo).catch(() => {});
          await mudarSe(pedido.id, "enviando", { estado: "erro", porcento: 0, arquivo: null, mensagem: "O serviço do painel não aceitou este arquivo. Confira o tamanho, até 50 MB, e envie de novo." }).catch(() => {});
          return;
        }
      }
      if (subiu) {
        const mudou = await mudarSe(pedido.id, "enviando", { estado: "esperando", porcento: 0 }).catch(() => null);
        if (mudou?.length === 0) await apagarArquivo(pedido.arquivo).catch(() => {}); // cancelado em outro lugar
        if (mudou) return;
      }
      if (sinal.aborted) return;
      pedido.aviso = CAIU;
      avisar();
      await esperar(ESPERAS[Math.min(vez, ESPERAS.length - 1)], sinal);
    }
  }

  return {
    quais: () => [...andando.keys()],
    /** O que está subindo aqui vale mais do que o que o banco diz. */
    juntar: (pedidos) => pedidos.map((p) => andando.get(p.id)?.pedido ?? p),

    /** Anota o pedido no banco antes de o arquivo sair daqui: assim nenhum arquivo fica sem dono na internet. */
    async comecar(arquivo, qualidade, aoTerminar) {
      const id = crypto.randomUUID(), final = arquivo.name.split(".").pop().toLowerCase();
      const controle = new AbortController();
      let anotado;
      const criado = new Promise((certo, errado) => { anotado = { certo, errado }; });
      const fim = navigator.locks.request(`envio-${id}`, async () => {
        anotar(id);
        let pedido;
        try {
          [pedido] = await tabela("pedidos", "POST", { id, nome: arquivo.name.slice(-255), qualidade, tamanho: arquivo.size, arquivo: `${id}.${final}` });
        } catch (erro) { return anotado.errado(erro); }
        pedido.criado = Date.parse(pedido.criado);
        andando.set(id, { pedido, controle, fim });
        anotado.certo(pedido);
        await levar(pedido, arquivo, controle.signal);
      }).finally(() => {
        andando.delete(id);
        if (!controle.signal.aborted) aoTerminar();
      });
      return criado;
    },

    async parar(id) {
      const envio = andando.get(id);
      envio?.controle.abort();
      await envio?.fim;
    },
    async pararTodos() { for (const id of [...andando.keys()]) await this.parar(id); },

    /** Página fechada no meio de um envio: se o arquivo chegou inteiro, o pedido segue. Se não, sai da internet. */
    async arrumar(pedidos) {
      const { held } = await navigator.locks.query();
      let mudou = false;
      for (const p of pedidos.filter((p) => p.estado === "enviando" && !andando.has(p.id))) {
        const parado = meus().includes(p.id) ? !held.some((trava) => trava.name === `envio-${p.id}`) : Date.now() - p.criado > DUAS_HORAS;
        if (!parado) continue;
        const achados = await pedir("/storage/v1/object/list/envios", { metodo: "POST", corpo: { prefix: "", search: p.id, limit: 1 } });
        const inteiro = achados[0]?.metadata?.size === p.tamanho;
        if (!inteiro && p.arquivo) await apagarArquivo(p.arquivo);
        await mudarSe(p.id, "enviando", inteiro ? { estado: "esperando", porcento: 0 } : { estado: "erro", porcento: 0, arquivo: null, mensagem: PELA_METADE });
        mudou = true;
      }
      // Só continua na anotação o que ainda está subindo, nesta aba ou em outra.
      const vivos = meus().filter((id) => held.some((trava) => trava.name === `envio-${id}`));
      localStorage.setItem(MEUS, JSON.stringify(vivos));
      return mudou;
    },

    /** Uma vez por hora, apaga da internet o arquivo que nenhum pedido aberto usa mais. */
    async varrer() {
      if (Date.now() - faxina < UMA_HORA) return;
      const arquivos = await pedir("/storage/v1/object/list/envios", { metodo: "POST", corpo: { prefix: "", limit: 1000 } });
      const usados = (await pedir("/rest/v1/pedidos?select=arquivo&arquivo=not.is.null&estado=in.(enviando,esperando,fazendo,erro)")).map((p) => p.arquivo);
      for (const { name, created_at } of arquivos)
        if (created_at && Date.now() - Date.parse(created_at) > UMA_HORA && !usados.includes(name)) await apagarArquivo(name);
      faxina = Date.now();
    },
  };
}

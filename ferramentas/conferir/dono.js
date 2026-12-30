// Peça: TESTES. Confere que o dono faz tudo o que deve, só com itens de teste, que são apagados no fim.

import { ARQUIVO, LINHAS, MUDANCAS, julgar } from "./invasor.js";

const DEPOSITOS = ["envios", "reels"];
const MARCA = "teste-de-acesso-"; // o começo do nome de todo arquivo de teste
const volta = { Prefer: "return=representation" };
const esperar = (segundos) => new Promise((pronto) => setTimeout(pronto, segundos * 1000));

/** pedirDono pede em nome do dono; pedir, sem login nenhum; endereco é o do projeto. */
export function testesDoDono(pedirDono, pedir, endereco, anotar) {
  const amostras = { linhas: {}, arquivos: {} };
  const banco = (caminho, metodo = "GET", corpo, extra = {}) => pedirDono(`/rest/v1/${caminho}`, { metodo, corpo, cabecalhos: { ...volta, ...extra } });
  const arquivos = (caminho, metodo = "GET", corpo) => pedirDono(`/storage/v1/${caminho}`, { metodo, corpo });
  const poder = (oque, deu) => { anotar(oque, "conseguir", deu ? "conseguiu" : "NÃO CONSEGUIU", deu); return deu; };
  const uma = (resposta) => resposta.ok && resposta.corpo?.length === 1;
  const baixar = (link) => fetch(link, { cache: "no-store", signal: AbortSignal.timeout(20_000) }).then((r) => ({ ok: r.ok, situacao: r.status }), () => ({ ok: false, situacao: 0 }));

  async function criar() {
    for (const [tabela, linha] of Object.entries(LINHAS)) {
      const resposta = await banco(tabela, "POST", linha(), tabela === "computador" ? { Prefer: "return=representation,resolution=merge-duplicates" } : {});
      if (poder(`Criar na tabela ${tabela}`, uma(resposta))) amostras.linhas[tabela] = resposta.corpo[0].id;
    }
    for (const deposito of DEPOSITOS) {
      const nome = `${MARCA}${crypto.randomUUID()}.jpg`;
      if (poder(`Enviar um arquivo no depósito ${deposito}`, (await arquivos(`object/${deposito}/${nome}`, "POST", ARQUIVO())).ok)) amostras.arquivos[deposito] = nome;
    }
    return Object.keys(amostras.linhas).length === 5 && Object.keys(amostras.arquivos).length === 2;
  }

  /** Depois das invasões: tudo que era do dono tem que estar igual, e nada novo pode ter aparecido. */
  async function conferirIntacto() {
    let intacto = true;
    for (const [tabela, id] of Object.entries(amostras.linhas)) {
      const resposta = await banco(`${tabela}?id=eq.${id}&select=*`);
      const [campo, invadido] = Object.entries(MUDANCAS[tabela])[0];
      intacto &&= uma(resposta) && resposta.corpo[0][campo] !== invadido && !String(resposta.corpo[0][campo]).startsWith("2000-");
    }
    for (const [deposito, nome] of Object.entries(amostras.arquivos)) {
      const lista = await arquivos(`object/list/${deposito}`, "POST", { prefix: "", limit: 1000 });
      intacto &&= lista.ok && lista.corpo.some((a) => a.name === nome) && !lista.corpo.some((a) => a.name.startsWith("invasor-"));
    }
    anotar("Conferir o que os outros tentaram mudar ou apagar", "estar tudo igual", intacto ? "tudo igual" : "ALGO MUDOU", intacto);
  }

  async function usar() {
    for (const [tabela, id] of Object.entries(amostras.linhas)) {
      poder(`Ler a tabela ${tabela}`, uma(await banco(`${tabela}?id=eq.${id}&select=*`)));
      poder(`Mudar na tabela ${tabela}`, uma(await banco(`${tabela}?id=eq.${id}`, "PATCH", MUDANCAS[tabela])));
    }
    for (const [deposito, nome] of Object.entries(amostras.arquivos)) {
      const ficha = (oque) => `${oque} no depósito ${deposito}`;
      const lista = await arquivos(`object/list/${deposito}`, "POST", { prefix: "", limit: 1000 });
      poder(ficha("Ver os nomes dos arquivos"), lista.ok && lista.corpo.some((a) => a.name === nome));
      poder(ficha("Abrir um arquivo"), (await arquivos(`object/authenticated/${deposito}/${nome}`)).ok);
      poder(ficha("Trocar um arquivo"), (await arquivos(`object/${deposito}/${nome}`, "PUT", ARQUIVO())).ok);
      const link = async (segundos) => `${endereco}/storage/v1${(await arquivos(`object/sign/${deposito}/${nome}`, "POST", { expiresIn: segundos })).corpo?.signedURL}`;
      poder(ficha("Abrir por um link temporário que ainda vale"), (await baixar(await link(60))).ok);
      const curto = await link(2), torto = (await link(60)).replace(/.{8}$/, "AAAAAAAA");
      await esperar(4);
      for (const [oque, endereco] of [["Abrir um link temporário vencido", curto], ["Abrir um link temporário adulterado", torto]]) {
        const { ok, situacao } = await baixar(endereco);
        const barrado = !ok && [400, 401, 403].includes(situacao);
        anotar(ficha(oque), "ser barrado", ok ? "PASSOU" : barrado ? "barrado" : `não deu para saber (${situacao})`, barrado, "Qualquer pessoa");
      }
    }
    const trocar = julgar(await banco("dono", "POST", { id: crypto.randomUUID() }));
    anotar("Trocar de dono pela internet", "ser barrado", trocar, trocar === "barrado");
  }

  async function apagar() {
    for (const tabela of ["ideias", "transcricoes", "pedidos", "reels", "computador"]) {
      const id = amostras.linhas[tabela];
      if (id !== undefined) poder(`Apagar na tabela ${tabela}`, uma(await banco(`${tabela}?id=eq.${id}`, "DELETE")));
    }
    for (const [deposito, nome] of Object.entries(amostras.arquivos)) {
      await arquivos(`object/${deposito}`, "DELETE", { prefixes: [nome] });
      const lista = await arquivos(`object/list/${deposito}`, "POST", { prefix: "", limit: 1000 });
      poder(`Apagar um arquivo no depósito ${deposito}`, lista.ok && !lista.corpo.some((a) => a.name === nome));
    }
  }
  return { amostras, criar, conferirIntacto, usar, apagar };
}

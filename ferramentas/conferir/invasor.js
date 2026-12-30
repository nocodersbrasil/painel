// Peça: TESTES. Tenta tudo o que um estranho tentaria, direto no serviço e não pela tela.
// Só mexe em itens de teste: se alguma tranca falhar, nada de verdade é perdido.

export const NINGUEM = "00000000-0000-4000-8000-000000000000"; // um código que não existe

// O que cada tabela aceita: uma linha válida, para a recusa ser da tranca e não de um dado errado.
export const LINHAS = {
  computador: () => ({ id: 1 }),
  pedidos: () => ({ nome: "teste de acesso.mp3", qualidade: "rapida", tamanho: 1000 }),
  transcricoes: () => ({ nome: "teste de acesso.mp3", qualidade: "rapida", duracao: 1, paragrafos: ["teste"] }),
  reels: () => ({ titulo: "teste de acesso", duracao: 1, tamanho: 1000, capa: "teste", video: "teste" }),
  ideias: () => ({ titulo: "teste de acesso" }),
};
export const MUDANCAS = {
  computador: { visto: "2000-01-01T00:00:00Z" }, pedidos: { nome: "invadido" }, transcricoes: { nome: "invadido" },
  reels: { titulo: "invadido" }, ideias: { titulo: "invadido" },
};
export const ARQUIVO = () => new Blob([new Uint8Array([255, 216, 255, 217])], { type: "image/jpeg" });

/** "barrado", "PASSOU" ou "não deu para saber" (sem resposta, ou recusa por outro motivo). */
export function julgar(resposta, { depositos = false } = {}) {
  const { ok, corpo } = resposta;
  if (ok) return Array.isArray(corpo) && !corpo.length ? "barrado" : "PASSOU";
  const situacao = Number(corpo?.statusCode) || resposta.situacao;
  // Nas tabelas só vale a recusa por falta de permissão (42501): uma chave errada também daria 401.
  return (depositos ? [403, 404].includes(situacao) : corpo?.code === "42501") ? "barrado" : `não deu para saber (${situacao})`;
}

/** conta: { token, id } ou {} para quem não entrou. amostras: { linhas: {tabela: id}, arquivos: {deposito: nome, ou null se não há arquivo lá} }. */
export async function invadir(pedir, conta, amostras, anotar) {
  const { token, id = NINGUEM } = conta;
  const banco = (caminho, dados = {}) => pedir(`/rest/v1/${caminho}`, { token, ...dados, cabecalhos: { Prefer: "return=representation" } });
  const arquivos = (caminho, dados = {}) => pedir(`/storage/v1/${caminho}`, { token, ...dados });
  const barrar = (oque, resposta, opcoes) => {
    const deu = julgar(resposta, opcoes);
    anotar(oque, "ser barrado", deu === "barrado" && resposta.ok ? "barrado: veio vazio" : deu, deu === "barrado");
  };
  // Nas tabelas, criar tem que ser recusado de verdade: "veio vazio" ali não serve de prova.
  const recusar = (oque, resposta) => {
    const deu = resposta.ok ? "PASSOU" : julgar(resposta);
    anotar(oque, "ser barrado", deu, deu === "barrado");
  };

  for (const [tabela, linha] of Object.entries(LINHAS)) {
    const filtro = `${tabela}?id=eq.${amostras.linhas?.[tabela] ?? (tabela === "computador" ? 1 : NINGUEM)}`;
    barrar(`Ler a tabela ${tabela}`, await banco(`${tabela}?select=*`));
    recusar(`Criar na tabela ${tabela}`, await banco(tabela, { metodo: "POST", corpo: linha() }));
    barrar(`Mudar na tabela ${tabela}`, await banco(filtro, { metodo: "PATCH", corpo: MUDANCAS[tabela] }));
    barrar(`Apagar na tabela ${tabela}`, await banco(filtro, { metodo: "DELETE" }));
  }
  barrar("Ler quem é o dono", await banco("dono?select=*"));
  recusar("Virar dono", await banco("dono", { metodo: "POST", corpo: { id } }));
  recusar("Tomar o lugar do dono", await banco(`dono?id=eq.${NINGUEM}`, { metodo: "PATCH", corpo: { id } }));
  recusar("Apagar o dono", await banco(`dono?id=eq.${NINGUEM}`, { metodo: "DELETE" }));

  barrar("Ver quais depósitos existem", await arquivos("bucket"), { depositos: true });
  for (const [deposito, amostra] of Object.entries(amostras.arquivos)) {
    const nome = amostra ?? "teste.mp4", qual = amostra ? " que existe" : "";
    const ficha = (oque) => `${oque} no depósito ${deposito}`;
    const d = { depositos: true };
    barrar(ficha("Listar os nomes dos arquivos"), await arquivos(`object/list/${deposito}`, { metodo: "POST", corpo: { prefix: "", limit: 100 } }), d);
    barrar(ficha(`Abrir um arquivo${qual}`), await arquivos(`object/authenticated/${deposito}/${nome}`), d);
    barrar(ficha("Adivinhar o endereço de um arquivo"), await arquivos(`object/authenticated/${deposito}/1.mp4`), d);
    const publico = await arquivos(`object/public/${deposito}/${nome}`);
    const fechado = !publico.ok && publico.situacao >= 400 && publico.situacao < 500 && publico.situacao !== 429;
    anotar(ficha("Abrir pelo endereço público"), "ser barrado", fechado ? "barrado" : publico.ok ? "PASSOU" : "não deu para saber", fechado);
    barrar(ficha("Criar um link temporário"), await arquivos(`object/sign/${deposito}/${nome}`, { metodo: "POST", corpo: { expiresIn: 60 } }), d);
    barrar(ficha("Enviar um arquivo"), await arquivos(`object/${deposito}/invasor-${crypto.randomUUID()}.jpg`, { metodo: "POST", corpo: ARQUIVO() }), d);
    barrar(ficha(`Trocar um arquivo${qual}`), await arquivos(`object/${deposito}/${nome}`, { metodo: "PUT", corpo: ARQUIVO() }), d);
    barrar(ficha(`Apagar um arquivo${qual}`), await arquivos(`object/${deposito}`, { metodo: "DELETE", corpo: { prefixes: [nome] } }), d);
  }
}

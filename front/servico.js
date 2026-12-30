// Peça: FRONT. Como o painel conversa com o Supabase: um pedido, uma resposta.

/** Devolve a função que faz pedidos. A resposta com situação 0 quer dizer "sem internet". */
export function servico({ endereco, chave }) {
  return async function pedir(caminho, { metodo = "GET", corpo, token, cabecalhos = {}, espera = 20_000 } = {}) {
    const arquivo = corpo instanceof Blob;
    try {
      const resposta = await fetch(endereco + caminho, {
        method: metodo,
        cache: "no-store",
        signal: AbortSignal.timeout(espera),
        headers: {
          apikey: chave,
          ...(token && { Authorization: `Bearer ${token}` }),
          ...(corpo !== undefined && !arquivo && { "Content-Type": "application/json" }),
          ...cabecalhos,
        },
        body: corpo === undefined || arquivo ? corpo : JSON.stringify(corpo),
      });
      const texto = await resposta.text();
      let lido = null;
      try { lido = JSON.parse(texto); } catch { /* arquivo ou resposta vazia */ }
      return { ok: resposta.ok, situacao: resposta.status, corpo: lido };
    } catch {
      return { ok: false, situacao: 0, corpo: null };
    }
  };
}

/** O que dizer quando o serviço não atende. Nunca mostra o texto original do erro. */
export const explicar = ({ situacao }) =>
  situacao === 0 ? "Não consegui falar com o painel na internet. Confira a conexão e tente de novo." :
  situacao === 429 ? "Foram tentativas demais em pouco tempo. Espere alguns minutos e tente de novo." :
  situacao >= 500 ? "O serviço do painel não respondeu. Se continuar, entre no site do Supabase e veja se o projeto está pausado." :
  "Não deu certo. Recarregue a página e tente de novo.";

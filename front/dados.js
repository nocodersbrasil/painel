// Peça: FRONT. De onde as telas tiram os dados: do Supabase do aluno, ou do exemplo se ele ainda não ligou o dele.

async function escolher() {
  const resposta = await fetch("config.json", { cache: "no-store" }).catch(() => null);
  if (!resposta || (!resposta.ok && resposta.status !== 404)) return { problema: "Não consegui abrir o painel. Confira a internet e recarregue a página." };
  const config = resposta.ok ? await resposta.json().catch(() => ({ problema: "O arquivo config.json do painel está com defeito." })) : {};
  if (config.problema) return config;
  return config.endereco ? (await import("./banco.js")).default(config) : (await import("./exemplo/dados.js")).default;
}

export default await escolher();

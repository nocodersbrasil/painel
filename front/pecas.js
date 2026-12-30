// Peça: FRONT. Os pedaços que as telas usam: criar elementos, datas, tamanhos, confirmações.

/** Cria um elemento. O texto entra sempre como texto: nada que venha do banco vira código. */
export function el(nome, dados = {}, ...dentro) {
  const novo = document.createElement(nome);
  for (const [chave, valor] of Object.entries(dados)) {
    if (valor === undefined || valor === null || valor === false) continue;
    if (chave.startsWith("ao")) novo.addEventListener(chave.slice(2).toLowerCase(), valor);
    else if (chave === "classe") novo.className = valor;
    else novo.setAttribute(chave, valor === true ? "" : valor);
  }
  novo.append(...dentro.flat().filter((item) => item !== null && item !== undefined && item !== false));
  return novo;
}

export const botao = (texto, aoClick, classe = "", dados = {}) =>
  el("button", { type: "button", classe, aoClick, ...dados }, texto);

/** Um campo de senha com o botão que mostra e esconde o que foi digitado. */
export function campoDeSenha(id, tipo, dados = {}) {
  const senha = el("input", { id, type: "password", autocomplete: tipo, required: true, ...dados });
  const olho = botao("Mostrar", () => {
    const visivel = senha.type === "text";
    senha.type = visivel ? "password" : "text";
    olho.textContent = visivel ? "Mostrar" : "Esconder";
    olho.setAttribute("aria-label", visivel ? "Mostrar a senha" : "Esconder a senha");
  }, "dentro", { "aria-label": "Mostrar a senha" });
  return { senha, caixa: el("div", { classe: "senha" }, senha, olho) };
}

/** Atualiza uma lista trocando só os itens que mudaram: o que a pessoa está usando não some. */
export function atualizarLista(lista, itens, desenhar) {
  const antigos = new Map([...lista.children].map((no) => [no.dataset.id, no]));
  const nos = itens.map((item) => {
    const retrato = JSON.stringify(item);
    const antigo = antigos.get(String(item.id));
    if (antigo?.retrato === retrato) return antigo;
    if (antigo?.retocar?.(item)) return Object.assign(antigo, { retrato });
    const novo = desenhar(item);
    novo.dataset.id = item.id;
    novo.retrato = retrato;
    return novo;
  });
  if (nos.length !== lista.children.length || nos.some((no, n) => no !== lista.children[n])) lista.replaceChildren(...nos);
}

export function quando(data) {
  const dia = new Date(data);
  const meiaNoite = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const passados = Math.round((meiaNoite(new Date()) - meiaNoite(dia)) / 86400000);
  const hora = dia.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  if (passados === 0) return `hoje, ${hora}`;
  if (passados === 1) return `ontem, ${hora}`;
  return dia.toLocaleDateString("pt-BR", { day: "numeric", month: "long" });
}

export function duracao(segundos) {
  const total = Math.round(segundos);
  const partes = [Math.floor(total / 60) % 60, total % 60].map((n) => String(n).padStart(2, "0"));
  const horas = Math.floor(total / 3600);
  return horas ? `${horas}:${partes.join(":")}` : `${Number(partes[0])}:${partes[1]}`;
}

export const tamanho = (bytes) => bytes >= 1e9 ? `${(bytes / 1e9).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} GB` :
  `${(bytes / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: bytes < 1e7 ? 1 : 0 })} MB`;

let relogio;
export function recado(texto) {
  const caixa = document.getElementById("recado");
  caixa.textContent = texto;
  caixa.classList.add("aparece");
  clearTimeout(relogio);
  relogio = setTimeout(() => caixa.classList.remove("aparece"), 4000);
}

/** Faz algo que pode falhar. Se falhar, diz o que houve e devolve false: a tela fica como estava. */
export async function tentar(acao) {
  try {
    await acao();
    return true;
  } catch (erro) {
    recado(erro.message);
    return false;
  }
}

export async function copiar(texto, aviso) {
  try {
    await navigator.clipboard.writeText(texto);
    recado(aviso);
  } catch {
    recado("O navegador não deixou copiar. Selecione o texto e aperte Ctrl+C.");
  }
}

export function baixarTexto(nome, texto) {
  const endereco = URL.createObjectURL(new Blob([texto], { type: "text/plain;charset=utf-8" }));
  el("a", { href: endereco, download: nome }).click();
  setTimeout(() => URL.revokeObjectURL(endereco), 1000);
}

/** Abre uma janela por cima da tela e a remove quando fecha. */
export function janela(classe, ...dentro) {
  const caixa = el("dialog", { classe, aoClick: (e) => e.target === caixa && caixa.close(), aoClose: () => caixa.remove() }, ...dentro);
  document.body.append(caixa);
  caixa.showModal();
  return caixa;
}

/** Pergunta antes de apagar. Devolve true só se a pessoa confirmar. */
export function confirmar(titulo, explicacao, acao) {
  return new Promise((responder) => {
    let sim = false;
    const caixa = janela("pergunta",
      el("h2", {}, titulo), el("p", {}, explicacao),
      el("div", { classe: "acoes" },
        botao("Voltar", () => caixa.close(), "leve", { autofocus: true }),
        botao(acao, () => { sim = true; caixa.close(); }, "perigo")));
    caixa.addEventListener("close", () => responder(sim));
  });
}

/** Quanto dos arquivos gratuitos já foi usado. */
/** O que o PC de casa quer contar, como um reel que não coube. Nada, na maior parte do tempo. */
export function avisoDoPC({ recado }) {
  return recado ? [el("p", { classe: "nota", role: "status" }, recado)] : [];
}

const simples = (texto) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Um campo de busca. Acento e letra maiúscula não importam, e todas as palavras precisam aparecer no nome. */
export function busca(rotulo, aoMudar) {
  const campo = el("input", { type: "search", classe: "busca", "aria-label": rotulo, placeholder: rotulo, autocomplete: "off", aoInput: aoMudar });
  return {
    campo,
    texto: () => campo.value.trim(),
    serve: (nome) => simples(campo.value).trim().split(/\s+/).every((palavra) => simples(nome).includes(palavra)),
  };
}

export function espaco({ usado, limite }) {
  const cheio = usado >= limite * 0.8, acabou = usado >= limite * 0.95;
  return el("div", { classe: `espaco${cheio ? " cheio" : ""}` },
    el("p", {}, el("strong", {}, tamanho(usado)), ` de ${tamanho(limite)} usados na internet`),
    el("progress", { max: limite, value: usado, "aria-label": "Espaço usado" }),
    cheio && el("p", { classe: "dica" }, `${acabou ? "O espaço está acabando: o próximo envio pode não caber." : "Está perto do limite."} Escolha em Reels os que podem sair daqui. Os originais continuam no PC.`));
}

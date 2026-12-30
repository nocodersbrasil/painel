// Peça: FRONT. Criar a senha nova. Só aparece para quem chegou pelo link do e-mail.

import dados from "../dados.js";
import { botao, campoDeSenha, el, recado } from "../pecas.js";

const MINIMO = 12;

export default function senhaNova(tela, aoTerminar) {
  const nova = campoDeSenha("nova", "new-password", { minlength: MINIMO });
  const outra = campoDeSenha("outra", "new-password");
  const erro = el("p", { classe: "aviso erro", role: "alert", hidden: true });
  const salvar = el("button", { type: "submit", classe: "cheio" }, "Guardar a senha nova");
  const reclamar = (texto) => { erro.textContent = texto; erro.hidden = false; };

  async function tentar(evento) {
    evento.preventDefault();
    erro.hidden = true;
    if (nova.senha.value !== outra.senha.value) return reclamar("As duas senhas estão diferentes. Digite de novo.");
    salvar.disabled = true;
    const problema = await dados.trocarSenha(nova.senha.value);
    salvar.disabled = false;
    nova.senha.value = outra.senha.value = "";
    if (problema && dados.trocando()) return reclamar(problema);
    aoTerminar(problema);
    if (!problema) recado("Senha trocada. Os outros navegadores foram desconectados.");
  }
  tela.append(el("form", { classe: "cartao senha-nova", aoSubmit: tentar },
    el("h1", {}, "Senha nova"),
    el("p", { classe: "nota" }, `Use pelo menos ${MINIMO} caracteres. Uma frase curta funciona bem.`),
    erro,
    el("label", { for: "nova" }, "Senha nova"), nova.caixa,
    el("label", { for: "outra" }, "Digite de novo"), outra.caixa,
    salvar,
    botao("Desistir", async () => { await dados.sair(); aoTerminar(); }, "link")));
  nova.senha.focus();
}

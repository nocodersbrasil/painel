// Peça: FRONT. Tela 1: entrar. Só existe um dono, então não há "criar conta".

import dados from "../dados.js";
import { botao, campoDeSenha, el } from "../pecas.js";

const PEDIDO = "Se este for o e-mail do dono, a mensagem chega em alguns minutos. Ela vem em inglês, do Supabase, com o assunto de trocar a senha. Abra o link neste mesmo navegador, com o painel aberto. São no máximo 2 e-mails por hora.";

export default function entrar(tela, aoEntrar, aviso) {
  const email = el("input", { id: "email", type: "email", autocomplete: "username", required: true });
  const { senha, caixa } = campoDeSenha("senha", "current-password");
  const manter = el("input", { type: "checkbox" });
  const erro = el("p", { classe: "aviso erro", role: "alert", hidden: true });
  const enviar = el("button", { type: "submit", classe: "cheio" }, "Entrar");
  const certo = el("p", { classe: "nota", role: "status", hidden: true });
  const mostrar = (onde, texto) => {
    for (const nota of [erro, certo]) nota.hidden = nota !== onde;
    onde.textContent = texto;
  };

  async function tentar(evento) {
    evento.preventDefault();
    erro.hidden = certo.hidden = true;
    enviar.disabled = true;
    const problema = await dados.entrar(email.value.trim(), senha.value, manter.checked);
    senha.value = "";
    enviar.disabled = false;
    if (problema) {
      mostrar(erro, problema);
      senha.focus();
    } else aoEntrar();
  }

  async function esqueci() {
    if (dados.exemplo) return mostrar(certo, "Nos dados de exemplo não há senha para recuperar: qualquer uma entra.");
    if (!email.value.trim() || !email.checkValidity()) {
      mostrar(erro, "Escreva o seu e-mail no campo acima e clique de novo em “Esqueci a senha”.");
      return email.focus();
    }
    esqueceu.disabled = true;
    const problema = await dados.esqueci(email.value.trim());
    esqueceu.disabled = false;
    mostrar(problema ? erro : certo, problema ?? PEDIDO);
  }
  const esqueceu = botao("Esqueci a senha", esqueci, "link");

  tela.append(el("div", { classe: "entrada" },
    el("section", { classe: "apresenta" },
      el("p", { classe: "marca" }, el("img", { src: "marca.svg", alt: "", width: 44, height: 44 }), "Painel"),
      el("h1", {}, "Seu PC de casa, de qualquer lugar."),
      el("p", {}, "Você pede aqui, de onde estiver. O computador de casa faz e devolve o resultado.")),
    el("form", { classe: "cartao", aoSubmit: tentar },
      el("h2", {}, "Entrar"),
      dados.exemplo && el("p", { classe: "nota" }, "Exemplo: qualquer e-mail e senha entram. Não use a sua senha de verdade."),
      erro, certo,
      el("label", { for: "email" }, "E-mail"), email,
      el("label", { for: "senha" }, "Senha"), caixa,
      el("label", { classe: "marcar" }, manter, el("span", {}, "Manter conectado", el("small", {}, "Só marque se este computador for seu."))),
      enviar,
      esqueceu)));
  if (aviso) mostrar(erro, aviso);
  email.focus();
}

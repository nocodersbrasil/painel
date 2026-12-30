// Peça: FRONT. O login do dono: entrar, continuar conectado, sair e trocar a senha.
// A senha vai direto para o Supabase e nunca é guardada. O que fica no navegador é só a sessão.

import { explicar } from "./servico.js";

const CHAVE = "painel-sessao", PEDIDO = "painel-senha-nova", FOLGA = 60_000;
const VENCEU = "Sua sessão terminou. Entre de novo.";

const ler = (lugar, nome) => { try { return JSON.parse(lugar.getItem(nome)); } catch { return null; } };
const emTexto = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");

export function criarSessao(pedir) {
  let aoCair = () => {};
  // Com "Manter conectado" a sessão fica no localStorage. Sem ele, no sessionStorage: some ao fechar a aba.
  const lugar = () => (ler(localStorage, CHAVE) ? localStorage : sessionStorage);
  const atual = () => ler(lugar(), CHAVE);
  const esquecer = () => { localStorage.removeItem(CHAVE); sessionStorage.removeItem(CHAVE); };
  const guardar = (onde, corpo, extra) => onde.setItem(CHAVE, JSON.stringify({
    token: corpo.access_token, renovar: corpo.refresh_token, vence: Date.now() + corpo.expires_in * 1000, ...extra }));

  /** Troca a sessão que venceu por uma nova. Uma aba por vez: cada código de renovação só vale uma vez. */
  function renovar(velho) {
    return navigator.locks.request(CHAVE, async () => {
      const sessao = atual();
      if (!sessao) return null;
      if (sessao.token !== velho) return sessao.token; // outra aba já renovou
      const resposta = await pedir("/auth/v1/token?grant_type=refresh_token", { metodo: "POST", corpo: { refresh_token: sessao.renovar } });
      if (atual()?.token !== velho) return null; // a pessoa saiu enquanto isso
      if (resposta.ok) {
        guardar(lugar(), resposta.corpo, { trocar: sessao.trocar });
        return resposta.corpo.access_token;
      }
      if (resposta.situacao >= 400 && resposta.situacao < 500 && resposta.situacao !== 429) {
        esquecer();
        aoCair(VENCEU);
      }
      return null; // sem internet: a sessão continua guardada
    });
  }

  /** O crachá que ainda vale, renovado se for preciso. Null se não há sessão ou internet. */
  async function cracha() {
    const sessao = atual();
    return !sessao ? null : sessao.vence - Date.now() > FOLGA ? sessao.token : renovar(sessao.token);
  }

  /** Faz um pedido em nome de quem entrou. Se o serviço disser que a sessão venceu, renova e tenta mais uma vez. */
  async function pedirLogado(caminho, dados = {}) {
    const token = await cracha();
    if (!token) return { ok: false, situacao: atual() ? 0 : 401, corpo: null };
    const resposta = await pedir(caminho, { ...dados, token });
    if (resposta.situacao !== 401) return resposta;
    const novo = await renovar(token);
    return novo ? pedir(caminho, { ...dados, token: novo }) : resposta;
  }

  async function encerrar(quais = "local") {
    const token = atual()?.token;
    if (token) await pedir(`/auth/v1/logout?scope=${quais}`, { metodo: "POST", token, espera: 5000 });
  }

  /** Só o dono fica. Qualquer outra conta é desligada aqui, e o banco também não entrega nada a ela. */
  async function conferirDono() {
    const resposta = await pedirLogado("/rest/v1/dono?select=id");
    if (resposta.ok && resposta.corpo.length === 1) return null;
    const problema = resposta.ok ? "Esta conta não é a do dono deste painel." : explicar(resposta);
    await encerrar();
    esquecer();
    return problema;
  }

  return {
    pedir: pedirLogado,
    cracha,
    aoCair: (funcao) => { aoCair = funcao; },
    entrou: () => !!atual() && !atual().trocar,
    trocando: () => !!atual()?.trocar,

    /** Devolve null se entrou, ou o que dizer. A mesma frase para e-mail que não existe e senha errada. */
    async entrar(email, senha, manter) {
      const resposta = await pedir("/auth/v1/token?grant_type=password", { metodo: "POST", corpo: { email, password: senha } });
      if (!resposta.ok) return [400, 401, 403, 422].includes(resposta.situacao) ? "E-mail ou senha não conferem." : explicar(resposta);
      esquecer();
      guardar(manter ? localStorage : sessionStorage, resposta.corpo);
      return conferirDono();
    },

    async sair() {
      const sessao = atual();
      if (sessao && sessao.vence - Date.now() < FOLGA) await renovar(sessao.token); // vencida, o serviço não aceitaria o pedido de sair
      const fim = encerrar();
      esquecer();
      await fim;
    },

    /** Pede o e-mail de senha nova. A resposta é sempre a mesma, exista a conta ou não. */
    async esqueci(email) {
      const segredo = emTexto(crypto.getRandomValues(new Uint8Array(48)));
      const prova = emTexto(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(segredo))));
      localStorage.setItem(PEDIDO, JSON.stringify(segredo));
      const volta = encodeURIComponent(`${location.origin}/`);
      const resposta = await pedir(`/auth/v1/recover?redirect_to=${volta}`, { metodo: "POST", corpo: { email, code_challenge: prova, code_challenge_method: "s256" } });
      return resposta.situacao === 0 || resposta.situacao >= 500 ? explicar(resposta) : null;
    },

    /** Quem chega pelo link do e-mail traz um código no endereço. Devolve o que dizer, ou null. */
    async chegar() {
      const partes = [new URLSearchParams(location.search), new URLSearchParams(location.hash.slice(1))];
      const codigo = partes[0].get("code"), erro = partes.some((p) => p.has("error") || p.has("error_code"));
      if (!codigo && !erro) return null;
      history.replaceState(null, "", location.pathname);
      if (erro) return "Este link já foi usado ou venceu. Peça outro em “Esqueci a senha”.";
      const segredo = ler(localStorage, PEDIDO);
      if (!segredo) return "Abra o link do e-mail neste mesmo navegador em que você pediu a senha nova, ou peça outro aqui.";
      const resposta = await pedir("/auth/v1/token?grant_type=pkce", { metodo: "POST", corpo: { auth_code: codigo, code_verifier: segredo } });
      if (!resposta.ok) return resposta.situacao >= 400 && resposta.situacao < 500 ? "Este link já foi usado ou venceu. Peça outro em “Esqueci a senha”." : explicar(resposta);
      localStorage.removeItem(PEDIDO);
      esquecer();
      guardar(sessionStorage, resposta.corpo, { trocar: true });
      return null;
    },

    /** Guarda a senha nova, desconecta os outros aparelhos e entra. */
    async trocarSenha(senha) {
      const resposta = await pedirLogado("/auth/v1/user", { metodo: "PUT", corpo: { password: senha } });
      if (!resposta.ok) {
        const motivo = resposta.corpo?.error_code;
        return motivo === "same_password" ? "Esta já é a sua senha. Escolha outra." :
          motivo === "weak_password" ? "Esta senha é fraca. Use uma mais comprida, com letras e números." :
          resposta.situacao === 401 ? "O tempo para trocar a senha acabou. Peça outro link." : explicar(resposta);
      }
      await encerrar("others");
      const { trocar, ...sessao } = atual();
      sessionStorage.setItem(CHAVE, JSON.stringify(sessao));
      return conferirDono();
    },
  };
}

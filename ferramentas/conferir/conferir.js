// Peça: TESTES. Confere as trancas no Supabase de verdade. Só abre neste PC, pelo abrir.bat, em /conferir/.
// O dono entra antes no painel, com "Manter conectado". A segunda conta entra aqui, e a senha dela não é guardada.

import { botao, campoDeSenha, el } from "/pecas.js";
import { servico } from "/servico.js";
import { criarSessao } from "/sessao.js";
import { testesDoDono } from "./dono.js";
import { invadir } from "./invasor.js";

const tela = document.getElementById("tela");
const config = await fetch("/config.json").then((r) => r.json());
const pedir = servico(config);
const dono = criarSessao(pedir);
const linhas = el("tbody", {});
const resumo = el("p", { classe: "resumo", role: "status" });
let certos = 0, errados = 0;

const anotar = (quem) => (oque, deveria, aconteceu, ok, outro) => {
  ok ? certos++ : errados++;
  linhas.append(el("tr", { classe: ok ? "" : "falhou" }, [outro ?? quem, oque, deveria, aconteceu, ok ? "Certo" : "ERRADO"].map((t) => el("td", {}, t))));
  resumo.textContent = `Testando... ${certos + errados} feitos.`;
};

async function rodar(testes) {
  tela.querySelectorAll("button").forEach((b) => { b.disabled = true; });
  linhas.replaceChildren();
  certos = errados = 0;
  const problema = await testes();
  resumo.textContent = problema ?? `Terminou: ${certos} certos, ${errados} errados.`;
  tela.querySelectorAll("button").forEach((b) => { b.disabled = false; });
}

const semLogin = () => invadir(pedir, {}, { arquivos: { envios: null, reels: null } }, anotar("Sem login"));

async function segundaConta(entrada, amostras) {
  let { access_token: token, refresh_token: renovar, user: { id } } = entrada;
  const nota = anotar("Segunda conta");
  await invadir(pedir, { token, id }, amostras, nota);
  // Ela pode escrever o que quiser no próprio cadastro. Isso não pode abrir nada.
  await pedir("/auth/v1/user", { metodo: "PUT", token, corpo: { data: { dono: true, role: "service_role" } } });
  const nova = await pedir("/auth/v1/token?grant_type=refresh_token", { metodo: "POST", corpo: { refresh_token: renovar } });
  token = nova.corpo?.access_token ?? token;
  const lidas = await pedir("/rest/v1/ideias?select=*", { token });
  const barrado = nova.ok && lidas.ok && lidas.corpo.length === 0;
  nota("Declarar-se dona no próprio cadastro e ler as ideias", "ser barrado", barrado ? "barrado: veio vazio" : "PASSOU ou não deu para saber", barrado);
  await pedir("/auth/v1/logout?scope=local", { metodo: "POST", token });
}

async function tudo(email, senha) {
  const entrada = await pedir("/auth/v1/token?grant_type=password", { metodo: "POST", corpo: { email, password: senha } });
  if (!entrada.ok) return "A segunda conta não entrou. Confira o e-mail e a senha dela.";
  const quem = await dono.pedir("/rest/v1/dono?select=id");
  if (!quem.ok || quem.corpo.length !== 1) return "Antes, entre no painel como dono, com “Manter conectado” marcado, e volte aqui.";
  if (quem.corpo[0].id === entrada.corpo.user.id) return "Esta é a conta do dono. Use a segunda conta, a de teste.";
  const testes = testesDoDono(dono.pedir, pedir, config.endereco, anotar("Dono"));
  try {
    if (!(await testes.criar())) return "O dono não conseguiu criar os itens de teste. Parei aqui.";
    await invadir(pedir, {}, testes.amostras, anotar("Sem login"));
    await segundaConta(entrada.corpo, testes.amostras);
    await testes.conferirIntacto();
    await testes.usar();
  } finally {
    await testes.apagar();
  }
}

const email = el("input", { id: "email", type: "email", autocomplete: "off", required: true });
const { senha, caixa } = campoDeSenha("senha", "off");
const formulario = el("form", { classe: "cartao senha-nova", aoSubmit: (e) => {
  e.preventDefault();
  const conta = [email.value.trim(), senha.value];
  email.value = senha.value = ""; // some da tela antes de começar
  rodar(() => tudo(...conta));
} }, el("h2", {}, "Testar tudo, com a segunda conta"),
el("p", { classe: "nota" }, dono.entrou() ? "O dono já entrou no painel. Digite aqui a conta de teste." : "Antes, entre no painel como dono neste navegador, com “Manter conectado” marcado."),
el("label", { for: "email" }, "E-mail da segunda conta"), email, el("label", { for: "senha" }, "Senha da segunda conta"), caixa,
el("button", { type: "submit", classe: "cheio" }, "Testar tudo"), botao("Testar só sem login", () => rodar(semLogin), "link"));

tela.append(el("h1", {}, "Testes de acesso"));
if (!config.endereco) tela.append(el("p", {}, config.problema ?? "Preencha antes o ligacao.txt, com o endereço e a chave do seu projeto."));
else tela.append(
  el("p", {}, "Cada linha é uma tentativa de verdade, feita direto no Supabase, e não pela tela."), formulario, resumo,
  el("table", {}, el("thead", {}, el("tr", {}, ["Quem", "O que tentou", "Deveria", "Aconteceu", "Resultado"].map((t) => el("th", {}, t)))), linhas));

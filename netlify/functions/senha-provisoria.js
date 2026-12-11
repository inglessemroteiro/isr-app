// ════════════════════════════════════════════════════════════════
// SENHA PROVISÓRIA — a escola entrega uma senha, a pessoa troca.
//
// O link por e-mail é o caminho bom, mas depende do e-mail chegar.
// Quando não chega (spam, endereço errado, caixa cheia), a escola não
// tinha o que fazer além de mandar outro link pelo mesmo caminho.
//
// Agora quem cuida da escola gera, na ficha, uma senha PROVISÓRIA e
// manda pelo WhatsApp. A pessoa entra com ela e, antes de ver qualquer
// coisa, escolhe a senha dela. A provisória deixa de valer na troca.
//
// Por que uma senha para CADA pessoa, e não uma só para todo mundo:
// este repositório é público e a senha estaria nele, e com uma senha
// comum basta saber o e-mail de alguém para entrar no lugar dela —
// no caso da equipe, na gestão inteira.
//
// Quem pode gerar:
//   — para uma ALUNA (ou qualquer pessoa da base): gestora, operação
//     ou comercial;
//   — para alguém da EQUIPE: só a gestora. A senha da equipe abre a
//     gestão, e quem abre a gestão de outra pessoa é a dona da escola.
// Professora não gera senha: ela não cuida de contas.
//
// A pessoa precisa estar na base da escola. Criar conta para um
// e-mail que a escola não conhece não serve para nada — a porta
// recusa depois — e abriria caminho para criar contas à toa.
//
// Endereço:  POST /.netlify/functions/senha-provisoria
// Corpo:     { "email": "..." }
// Sessão:    o token do Netlify Identity de quem está na gestão
//            (Authorization: Bearer …), como em conta-da-aluna.
// Resposta:  { ok: true, email, senha, criouConta }
// ════════════════════════════════════════════════════════════════

const crypto = require("crypto");

const MOTIVOS = ["sem_sessao", "fora_da_equipe", "sem_permissao", "so_gestora",
  "fora_da_base", "sem_base", "base_fora", "base_recusou", "sem_email",
  "identity_desligado", "identity_recusou", "erro_inesperado"];

const URL_BASE = process.env.ISR_BASE_URL;
const CHAVE_BASE = process.env.ISR_BASE_CHAVE || "";

const PAPEIS_QUE_GERAM = ["gestora", "operacao", "comercial"];

// Sem letras que se confundem lidas no celular (l, 1, o, 0, i).
const ALFABETO = "abcdefghjkmnpqrstuvwxyz23456789";
// O formato é conhecido de propósito: trocar-senha recusa uma senha
// nova com esta cara, para a provisória não virar a definitiva.
const FORMATO_PROVISORIA = /^isr-[a-z0-9]{6}$/i;

function sortearSenha() {
  const bytes = crypto.randomBytes(6);
  let s = "isr-";
  for (let i = 0; i < 6; i++) s += ALFABETO[bytes[i] % ALFABETO.length];
  return s;
}

function motivado(err, motivo) { err.motivo = motivo; return err; }

function equipeDaVariavel() {
  return String(process.env.ISR_EQUIPE_EMAILS || "")
    .split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
}

async function pedirBase(corpo) {
  if (!URL_BASE) throw motivado(new Error("sem base"), "sem_base");
  if (CHAVE_BASE) corpo.chave = CHAVE_BASE;
  const relogio = AbortSignal.timeout ? AbortSignal.timeout(7000) : undefined;
  let r;
  try {
    r = await fetch(URL_BASE, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(corpo),
      signal: relogio
    });
  } catch (e) {
    throw motivado(new Error("base sem resposta"), "base_fora");
  }
  if (!r.ok) throw motivado(new Error("base " + r.status), "base_fora");
  return await r.json();
}

// A equipe inteira e a ficha do e-mail pedido, numa pergunta só.
// Base antiga, que não conhece "acessoConfere": o banco inteiro.
async function conferirNaBase(email) {
  let d = null;
  try {
    d = await pedirBase({ action: "acessoConfere", email: email || "" });
  } catch (e) {
    if ((e && e.motivo) === "base_fora" || (e && e.motivo) === "sem_base") throw e;
    d = null;
  }
  if (d && d.ok && d.data && Array.isArray(d.data.equipe)
      && Object.prototype.hasOwnProperty.call(d.data, "pessoa")) {
    return d.data;
  }
  const velha = await pedirBase({ action: "sistemaLoad" });
  if (velha && velha.ok === false) throw motivado(new Error("base recusou"), "base_recusou");
  const dados = (velha && velha.data) || null;
  if (!dados || typeof dados !== "object") {
    throw motivado(new Error("base sem dados"), "base_recusou");
  }
  const alvo = String(email || "").trim().toLowerCase();
  const achada = (dados.pessoas || []).filter((x) =>
    x && !x.apagado && String(x.email || "").trim().toLowerCase() === alvo)[0] || null;
  return { equipe: dados.equipe || [], pessoa: achada };
}

function fichaNaEquipe(equipe, email) {
  return (equipe || []).filter((x) =>
    x && !x.apagado && String(x.email || "").trim().toLowerCase() === email)[0] || null;
}

async function acharConta(ident, email) {
  const cabecalho = { Authorization: "Bearer " + ident.token };
  const ler = async (url) => {
    const r = await fetch(url, { headers: cabecalho });
    if (!r.ok) throw motivado(new Error("identity " + r.status), "identity_recusou");
    return await r.json();
  };
  const bate = (u) => u && String(u.email || "").trim().toLowerCase() === email;
  try {
    const d = await ler(ident.url + "/admin/users?filter=" + encodeURIComponent(email));
    const achada = ((d && d.users) || []).filter(bate)[0];
    if (achada) return achada;
  } catch (e) {
    if ((e && e.motivo) !== "identity_recusou") throw e;
  }
  for (let pagina = 1; pagina <= 20; pagina++) {
    const d = await ler(ident.url + "/admin/users?per_page=100&page=" + pagina);
    const lista = (d && d.users) || [];
    const achada = lista.filter(bate)[0];
    if (achada) return achada;
    if (lista.length < 100) break;
  }
  return null;
}

function resposta(headers, status, corpo) {
  return { statusCode: status, headers, body: JSON.stringify(corpo) };
}

exports.handler = async (event, context) => {
  const headers = { "Content-Type": "application/json" };
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers, body: "" };
  if (event.httpMethod !== "POST") {
    return resposta(headers, 405, { ok: false, motivo: "erro_inesperado", erro: "use POST" });
  }

  let corpo = {};
  try { corpo = JSON.parse(event.body || "{}"); } catch (e) {}

  const quem = context && context.clientContext && context.clientContext.user;
  const emailDeQuem = String((quem && quem.email) || "").trim().toLowerCase();
  if (!emailDeQuem) {
    return resposta(headers, 401, { ok: false, motivo: "sem_sessao",
      erro: "Sem sessão de gestão." });
  }

  const email = String(corpo.email || "").trim().toLowerCase();
  if (!email || email.indexOf("@") < 1) {
    return resposta(headers, 400, { ok: false, motivo: "sem_email", erro: "e-mail ausente" });
  }

  let base;
  try {
    base = await conferirNaBase(email);
  } catch (err) {
    console.error("senha-provisoria · base:", err);
    const motivo = (err && err.motivo) || "base_fora";
    return resposta(headers, motivo === "base_fora" ? 503 : 502, { ok: false, motivo,
      erro: motivo === "sem_base" ? "Este site não está ligado a base nenhuma."
        : motivo === "base_recusou" ? "A base da escola recusou o pedido do site."
          : "A base da escola não respondeu agora." });
  }
  const equipe = base.equipe || [];
  if (!equipe.length) {
    return resposta(headers, 502, { ok: false, motivo: "sem_base",
      erro: "A base não devolveu a equipe." });
  }

  // quem pede
  const eu = fichaNaEquipe(equipe, emailDeQuem);
  const meusPapeis = (eu && eu.papeis) || [];
  const souGestora = meusPapeis.indexOf("gestora") >= 0;
  const possoGerar = souGestora
    || meusPapeis.some((pp) => PAPEIS_QUE_GERAM.indexOf(pp) >= 0)
    || equipeDaVariavel().indexOf(emailDeQuem) >= 0;
  if (!possoGerar) {
    return resposta(headers, 401, { ok: false, conta: emailDeQuem,
      motivo: eu ? "sem_permissao" : "fora_da_equipe",
      erro: "Esta conta não pode gerar senha provisória." });
  }

  // para quem
  const alvoNaEquipe = fichaNaEquipe(equipe, email);
  const alvoNaBase = !!(base.pessoa && !base.pessoa.apagado);
  if (!alvoNaEquipe && !alvoNaBase) {
    return resposta(headers, 404, { ok: false, motivo: "fora_da_base", email,
      erro: "Este e-mail não está em nenhuma ficha da escola." });
  }
  if (alvoNaEquipe && !souGestora && email !== emailDeQuem) {
    return resposta(headers, 403, { ok: false, motivo: "so_gestora", email,
      erro: "Senha de quem é da equipe, só a gestora gera." });
  }

  const ident = context && context.clientContext && context.clientContext.identity;
  if (!ident || !ident.url || !ident.token) {
    return resposta(headers, 500, { ok: false, motivo: "identity_desligado",
      erro: "Identity não está ativo neste site." });
  }

  const senha = sortearSenha();
  const marca = { trocarSenha: true, senhaProvisoriaEm: new Date().toISOString(),
    senhaProvisoriaPor: emailDeQuem };
  try {
    const u = await acharConta(ident, email);
    let r;
    if (u) {
      // conta convidada e nunca aberta também serve: confirm a libera
      r = await fetch(ident.url + "/admin/users/" + encodeURIComponent(u.id), {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + ident.token },
        body: JSON.stringify({ password: senha, confirm: true, app_metadata: marca })
      });
    } else {
      r = await fetch(ident.url + "/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + ident.token },
        body: JSON.stringify({ email, password: senha, confirm: true, app_metadata: marca })
      });
    }
    if (!r.ok) {
      const t = await r.text().catch(() => "");
      console.error("senha-provisoria · Identity", r.status, String(t).slice(0, 300));
      return resposta(headers, 502, { ok: false, motivo: "identity_recusou",
        erro: "O Identity respondeu " + r.status + "." });
    }
    return resposta(headers, 200, { ok: true, email, senha, criouConta: !u });
  } catch (err) {
    console.error("senha-provisoria erro:", err);
    const motivo = (err && err.motivo) === "identity_recusou" ? "identity_recusou" : "erro_inesperado";
    return resposta(headers, 502, { ok: false, motivo, erro: String((err && err.message) || err) });
  }
};

exports.FORMATO_PROVISORIA = FORMATO_PROVISORIA;
exports.MOTIVOS = MOTIVOS;

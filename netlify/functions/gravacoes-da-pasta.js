// ════════════════════════════════════════════════════════════════
// AS GRAVAÇÕES QUE ESTÃO DENTRO DE UMA PASTA DO DRIVE
//
// O Meet grava a aula e deixa o arquivo numa pasta do Drive, uma
// pasta por turma, com o nome e a data da aula no nome do arquivo:
//
//   "Essentials (A2) MON 13h BR| 17h NL Group Session
//    - 2026/12/07 12:59 GMT-03:00 – Recording"
//
// Até aqui, publicar essas gravações era abrir a pasta, abrir cada
// arquivo, copiar o link de cada um e colar um por um na chamada da
// aula correspondente. Sete aulas por turma, oito turmas. O engano
// fácil é copiar o link da PASTA, que funciona e leva a aluna a uma
// lista de arquivos para procurar dentro.
//
// Esta função devolve o que está na pasta. Quem casa cada arquivo com
// a aula é o sistema, pela data no nome.
//
// O QUE ELA PRECISA
//
//   GOOGLE_API_KEY, no painel do Netlify (Site configuration →
//   Environment variables). Uma chave de API do Google com a Drive
//   API ligada. Ela só lê, e só alcança o que já está compartilhado
//   por link — que é como as pastas de gravação do ISR estão.
//
//   Sem a chave, a função recusa e diz isso. Não existe modo aberto.
//
// QUEM PODE CHAMAR
//
//   Quem está com a sessão da equipe aberta. É a mesma regra do
//   arquivo que a aluna manda com a tarefa.
const CHAVE = process.env.GOOGLE_API_KEY;

// ── PELO BANCO CENTRAL, E NÃO PELA CHAVE ────────────────────────
//
// A chave de API do Google só LISTA o que está dentro de uma pasta
// pública na busca. As pastas da escola são "qualquer pessoa com o
// link", e o Google respondeu "insufficientFilePermissions" com tudo
// certo dos dois lados. Quem enxerga as pastas é a conta da escola, e
// o Apps Script do banco central roda com ela: é por ele que a leitura
// passa agora. A chave fica só como caminho de reserva, para quando o
// banco central não estiver configurado.
const URL_BASE = process.env.ISR_BASE_URL;
const CHAVE_BASE = process.env.ISR_BASE_CHAVE || "";

async function viaBase(params) {
  const sep = URL_BASE.indexOf("?") >= 0 ? "&" : "?";
  const qs = Object.keys(params).map((k) => k + "=" + encodeURIComponent(params[k])).join("&");
  let r, corpo = null;
  try {
    r = await fetch(URL_BASE + sep + "action=pastasDeGravacao&" + qs
      + (CHAVE_BASE ? "&chave=" + encodeURIComponent(CHAVE_BASE) : ""), { redirect: "follow" });
    corpo = await r.json();
  } catch (e) {
    return resposta(502, { ok: false, erro: "O banco central não respondeu agora. Tente de novo em instantes." });
  }
  // o script antigo não conhece a ação e responde com a ficha dele
  // ({ ok: true, servico: ... }), sem pastas: isso é "falta publicar"
  const antigo = !!(corpo && corpo.servico && !corpo.pastas && !corpo.arquivos);
  if (corpo && corpo.ok && !antigo) return resposta(200, corpo);
  const erro = String((corpo && (corpo.error || corpo.erro)) || "");
  if (antigo || /a[çc][ãa]o desconhecida/i.test(erro)) {
    return resposta(503, { ok: false, erro: "O Apps Script do banco central ainda não sabe ler as pastas do Drive. "
      + "Cole a versão nova do arquivo apps-script-sistema.js no Apps Script e publique uma nova versão "
      + "(Implantar → Gerenciar implantações → editar → Nova versão), autorizando o acesso ao Drive." });
  }
  if (/chave do sistema/i.test(erro)) {
    return resposta(502, { ok: false, erro: "O banco central recusou a chave do sistema (ISR_BASE_CHAVE)." });
  }
  return resposta(502, { ok: false, erro: erro || "O banco central não conseguiu ler o Drive." });
}

const CABECALHOS = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store"
};

function resposta(status, corpo) {
  return { statusCode: status, headers: CABECALHOS, body: JSON.stringify(corpo) };
}

// O endereço da pasta chega em duas formas, e o que interessa é o id:
//   drive.google.com/drive/folders/<id>
//   drive.google.com/drive/u/0/folders/<id>
function idDaPasta(texto) {
  const t = String(texto || "").trim();
  const m = /\/folders\/([A-Za-z0-9_-]{10,})/.exec(t);
  if (m) return m[1];
  // já veio só o id
  return /^[A-Za-z0-9_-]{10,}$/.test(t) ? t : "";
}

// ── A PASTA GERAL: TODAS AS TURMAS DE UMA VEZ ──────────────────
//
// O Meet guarda a pasta de cada turma dentro de uma pasta só ("Google
// Meet"). Com ?raiz=<id>, a função devolve as pastas que estão nela,
// cada uma com os arquivos que tem dentro. Quem decide qual pasta é de
// qual turma é o sistema, pelo dia e horário no nome.
// ── O MOTIVO DA RECUSA, COMO O GOOGLE O DÁ ─────────────────────
//
// Toda recusa do Drive virava "confira se a pasta está compartilhada".
// A escola conferiu, a pasta estava certa, e a tela continuou dizendo
// a mesma coisa: o defeito era a CHAVE, e a mensagem mandava procurar
// noutro lugar. O Google diz o motivo; esta função o traduz.
async function explicarRecusa(r, oQue) {
  let corpo = null;
  try { corpo = await r.json(); } catch (e) { corpo = null; }
  const err = (corpo && corpo.error) || {};
  const razoes = [];
  (err.errors || []).forEach((x) => x && x.reason && razoes.push(String(x.reason)));
  (err.details || []).forEach((x) => x && x.reason && razoes.push(String(x.reason)));
  if (err.status) razoes.push(String(err.status));
  const msg = String(err.message || "");
  const tem = (re) => razoes.some((x) => re.test(x)) || re.test(msg);
  if (tem(/REFERRER|referer/i)) {
    return "A chave do Google (GOOGLE_API_KEY) está limitada a sites, e o servidor não é um site. "
      + "No Google Cloud, em Credenciais, abra a chave e troque \"Restrições de aplicativo\" para \"Nenhuma\".";
  }
  if (tem(/accessNotConfigured|SERVICE_DISABLED|has not been used|is disabled/i)) {
    return "A Google Drive API não está ligada no projeto desta chave. "
      + "No Google Cloud, em APIs e serviços → Biblioteca, procure \"Google Drive API\" e clique em Ativar.";
  }
  if (tem(/API_KEY_SERVICE_BLOCKED|blocked/i)) {
    return "A chave do Google não tem permissão para usar a Google Drive API. "
      + "No Google Cloud, em Credenciais, abra a chave e inclua a Google Drive API em \"Restrições de API\".";
  }
  if (tem(/keyInvalid|API_KEY_INVALID|not valid/i)) {
    return "A chave do Google (GOOGLE_API_KEY) não é válida. Confira se ela foi colada inteira no Netlify.";
  }
  if (r.status === 404 || tem(/notFound/i)) {
    return "O Drive não encontrou " + oQue + ". Confira se ela está compartilhada como \"qualquer pessoa com o link\".";
  }
  return "O Drive recusou (" + r.status + (razoes[0] ? " · " + razoes[0] : "") + ")"
    + (msg ? ": " + msg.slice(0, 200) : ".");
}

async function listarTudo(q, campos) {
  const out = [];
  let token = "";
  for (let i = 0; i < 20; i++) {
    const url = "https://www.googleapis.com/drive/v3/files"
      + "?q=" + encodeURIComponent(q)
      + "&fields=" + encodeURIComponent("nextPageToken,files(" + campos + ")")
      + "&pageSize=1000&key=" + encodeURIComponent(CHAVE)
      + (token ? "&pageToken=" + encodeURIComponent(token) : "");
    const r = await fetch(url);
    if (!r.ok) {
      const e = new Error("drive"); e.status = r.status;
      e.explicacao = await explicarRecusa(r, "a pasta geral das gravações");
      throw e;
    }
    const d = await r.json();
    (d.files || []).forEach((f) => out.push(f));
    token = d.nextPageToken || "";
    if (!token) break;
  }
  return out;
}

async function pastasDaRaiz(raiz) {
  if (!raiz) return resposta(400, { ok: false, erro: "endereço de pasta do Drive inválido" });
  const PASTA = "application/vnd.google-apps.folder";
  let pastas, arquivos = [];
  try {
    pastas = await listarTudo("'" + raiz + "' in parents and mimeType = '" + PASTA
      + "' and trashed = false", "id,name");
    // os arquivos de várias pastas numa consulta só, de 20 em 20
    for (let i = 0; i < pastas.length; i += 20) {
      const grupo = pastas.slice(i, i + 20).map((p) => "'" + p.id + "' in parents").join(" or ");
      const fs = await listarTudo("(" + grupo + ") and mimeType != '" + PASTA
        + "' and trashed = false", "id,name,mimeType,parents");
      arquivos = arquivos.concat(fs);
    }
  } catch (e) {
    if (e && e.explicacao) {
      return resposta(e.status === 404 ? 404 : 502, { ok: false, erro: e.explicacao });
    }
    return resposta(502, { ok: false, erro: "não foi possível falar com o Drive" });
  }
  const porPasta = {};
  arquivos.forEach((f) => (f.parents || []).forEach((p) => {
    (porPasta[p] = porPasta[p] || []).push({
      id: f.id, nome: String(f.name || "").trim(), tipo: f.mimeType || "",
      link: "https://drive.google.com/file/d/" + f.id + "/view"
    });
  }));
  return resposta(200, { ok: true, raiz: raiz,
    pastas: pastas.map((p) => ({ id: p.id, nome: String(p.name || "").trim(),
      arquivos: porPasta[p.id] || [] })) });
}

exports.handler = async (event, context) => {
  const usuario = context && context.clientContext && context.clientContext.user;
  if (!usuario) return resposta(401, { ok: false, erro: "sessão necessária" });

  const q = event.queryStringParameters || {};
  if (URL_BASE) {
    if (q.raiz) {
      const raiz = idDaPasta(q.raiz);
      if (!raiz) return resposta(400, { ok: false, erro: "endereço de pasta do Drive inválido" });
      return viaBase({ raiz: raiz });
    }
    const umaPasta = idDaPasta(q.pasta);
    if (!umaPasta) return resposta(400, { ok: false, erro: "endereço de pasta do Drive inválido" });
    return viaBase({ pasta: umaPasta });
  }

  if (!CHAVE) {
    return resposta(503, { ok: false, semChave: true,
      erro: "A chave do Google não está configurada. Ela se chama GOOGLE_API_KEY e "
        + "vai no painel do Netlify, em Site configuration → Environment variables." });
  }

  if (q.raiz) return pastasDaRaiz(idDaPasta(q.raiz));
  const pasta = idDaPasta(q.pasta);
  if (!pasta) return resposta(400, { ok: false, erro: "endereço de pasta do Drive inválido" });

  const url = "https://www.googleapis.com/drive/v3/files"
    + "?q=" + encodeURIComponent("'" + pasta + "' in parents and trashed = false")
    + "&fields=" + encodeURIComponent("files(id,name,mimeType,modifiedTime)")
    + "&pageSize=200&orderBy=name&key=" + encodeURIComponent(CHAVE);

  let r;
  try {
    r = await fetch(url);
  } catch (e) {
    return resposta(502, { ok: false, erro: "não foi possível falar com o Drive" });
  }
  if (!r.ok) {
    return resposta(r.status === 404 ? 404 : 502,
      { ok: false, erro: await explicarRecusa(r, "esta pasta") });
  }

  let dados;
  try { dados = await r.json(); } catch (e) { dados = null; }
  const arquivos = ((dados && dados.files) || [])
    // pasta dentro de pasta não é gravação
    .filter((f) => f && f.mimeType !== "application/vnd.google-apps.folder")
    .map((f) => ({
      id: f.id,
      nome: String(f.name || "").trim(),
      tipo: f.mimeType || "",
      link: "https://drive.google.com/file/d/" + f.id + "/view"
    }));

  return resposta(200, { ok: true, pasta: pasta, arquivos: arquivos });
};

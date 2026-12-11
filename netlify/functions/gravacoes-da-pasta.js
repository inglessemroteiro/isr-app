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
    if (!r.ok) { const e = new Error("drive"); e.status = r.status; throw e; }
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
    if (e && (e.status === 403 || e.status === 404)) {
      return resposta(404, { ok: false, erro: "O Drive não devolveu a pasta geral das gravações. "
        + "Confira se ela está compartilhada como \"qualquer pessoa com o link\"." });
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

  if (!CHAVE) {
    return resposta(503, { ok: false, semChave: true,
      erro: "A chave do Google não está configurada. Ela se chama GOOGLE_API_KEY e "
        + "vai no painel do Netlify, em Site configuration → Environment variables." });
  }

  const q = event.queryStringParameters || {};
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
    // 403 e 404 aqui querem dizer quase sempre a mesma coisa: a pasta
    // não está compartilhada por link, e a chave não alcança o que é
    // privado. Dizer isso poupa a procura pelo defeito errado.
    if (r.status === 403 || r.status === 404) {
      return resposta(404, { ok: false, erro: "O Drive não devolveu esta pasta. "
        + "Confira se ela está compartilhada como \"qualquer pessoa com o link\"." });
    }
    return resposta(502, { ok: false, erro: "o Drive respondeu " + r.status });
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

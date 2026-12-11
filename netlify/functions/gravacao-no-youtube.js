// ════════════════════════════════════════════════════════════════
// A GRAVAÇÃO VOLTA DO YOUTUBE
//
// O player do Drive embutido na página não toca em muitos navegadores
// ("Não foi possível carregar o vídeo"), e às vezes nem o Drive aberto
// direto toca. O do YouTube toca em qualquer um. Por isso cada gravação
// nova das pastas das turmas vai também para o YouTube, como NÃO
// LISTADO:
//
//   1. O banco central (Apps Script), de hora em hora, acha as
//      gravações deste ciclo que ainda não estão no YouTube e manda
//      cada uma à automação do Zapier, com um código de uso único.
//   2. O Zapier sobe o vídeo no canal da escola.
//   3. O Zapier chama ESTA função com o id do arquivo, o código do
//      vídeo e o código de uso único.
//   4. Esta função repassa ao banco central com a chave do sistema,
//      que o Zapier não tem. O banco só guarda se o código conferir.
//
// A partir daí, o banco central responde a lista das pastas com o
// link do YouTube no lugar do link do Drive, e o sistema publica esse.
//
// Não pede sessão: quem chama é o Zapier, não uma pessoa. O que
// protege é o código de uso único, que só o banco central conhece.
// ════════════════════════════════════════════════════════════════

const URL_BASE = process.env.ISR_BASE_URL;
const CHAVE_BASE = process.env.ISR_BASE_CHAVE || "";

const CABECALHOS = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store"
};

function resposta(status, corpo) {
  return { statusCode: status, headers: CABECALHOS, body: JSON.stringify(corpo) };
}

exports.handler = async (event) => {
  const q = (event && event.queryStringParameters) || {};
  let dados = q;
  if (event && event.httpMethod === "POST" && event.body) {
    try { dados = Object.assign({}, q, JSON.parse(event.body)); } catch (e) { /* fica a query */ }
  }
  const arquivo = String(dados.arquivo || "").trim();
  const video = String(dados.video || "").trim();
  const token = String(dados.token || "").trim();
  if (!/^[A-Za-z0-9_-]{20,}$/.test(arquivo) || !/^[A-Za-z0-9_-]{11}$/.test(video)
      || !/^[A-Za-z0-9]{32,}$/.test(token)) {
    return resposta(400, { ok: false, erro: "pedido incompleto" });
  }
  if (!URL_BASE) return resposta(503, { ok: false, erro: "banco central não configurado" });
  const sep = URL_BASE.indexOf("?") >= 0 ? "&" : "?";
  const url = URL_BASE + sep + "action=gravacaoNoYoutube"
    + "&arquivo=" + encodeURIComponent(arquivo)
    + "&video=" + encodeURIComponent(video)
    + "&token=" + encodeURIComponent(token)
    + (CHAVE_BASE ? "&chave=" + encodeURIComponent(CHAVE_BASE) : "");
  let corpo = null;
  try {
    const r = await fetch(url, { redirect: "follow" });
    corpo = await r.json();
  } catch (e) {
    return resposta(502, { ok: false, erro: "o banco central não respondeu" });
  }
  // O banco na versão antiga não conhece a ação e responde a ficha
  // dele — { ok: true, servico: … } — sem guardar nada. Esse "ok" é
  // falso: conferir a ficha ANTES, senão o Zapier recebe sucesso e o
  // vídeo nunca chega às aulas.
  if (corpo && corpo.servico) {
    return resposta(503, { ok: false, erro: "o banco central ainda não sabe guardar o vídeo do YouTube",
      versaoDoBanco: String(corpo.versao || "") });
  }
  if (corpo && corpo.ok) return resposta(200, { ok: true });
  return resposta(409, { ok: false, erro: String((corpo && (corpo.error || corpo.erro)) || "recusado") });
};

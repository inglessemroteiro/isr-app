// ════════════════════════════════════════════════════════════════
// O ARQUIVO QUE A ALUNA MANDA COM A TAREFA
//
// A tarefa de casa chegava por WhatsApp: a foto do caderno, o áudio
// da leitura. Saía da aula e não voltava — a professora corrigia na
// conversa e aquilo morria ali.
//
// Esta função guarda o arquivo e devolve um endereço. O endereço vai
// para a entrega, que é um registro da escola e viaja na
// sincronização como o resto.
//
// DUAS AÇÕES, NA MESMA PORTA
//
//   POST  guarda. Precisa de sessão: o corpo traz o nome, o tipo e o
//         conteúdo em base64. Devolve { ok, url, nome, tipo, tamanho }.
//
//   GET   devolve o arquivo. NÃO pede sessão, e isso é uma decisão:
//         o endereço traz um identificador de 32 caracteres sorteado,
//         e é por ele que a professora abre o arquivo clicando no
//         link, do jeito que ela abre qualquer anexo. Um GET com
//         sessão não funcionaria num <a href>, que não carrega
//         cabeçalho. É a mesma regra do link de gravação que a escola
//         já usa: quem tem o endereço, abre.
//
// O QUE NÃO PASSA
//
//   — quem não está com a sessão aberta não guarda nada;
//   — tipo fora da lista: imagem, PDF, áudio e texto. Nada de
//     executável, nada de HTML (que viraria página do nosso domínio);
//   — acima de 4 MB. O limite do corpo de uma função é 6 MB e o
//     base64 engorda o arquivo em um terço, então 4 MB de arquivo é o
//     que cabe de verdade.
//
// Variáveis no Netlify: nenhuma. O armazenamento de blobs vem ligado
// com o site; se não estiver, a função devolve "sem_armazenamento" e
// o app da aluna diz isso, em vez de perder a tarefa dela em silêncio.
//
// Endereço:  POST /.netlify/functions/entrega-arquivo
//            GET  /.netlify/functions/entrega-arquivo?id=<id>
// ════════════════════════════════════════════════════════════════

const LOJA = "entregas";
const LIMITE_BYTES = 4 * 1024 * 1024;

// Lista fechada, e por extenso: um "começa com image/" deixaria passar
// image/svg+xml, que é documento com script dentro.
const TIPOS = {
  "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif",
  "image/webp": "webp", "image/heic": "heic", "image/heif": "heif",
  "application/pdf": "pdf",
  "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/aac": "aac",
  "audio/ogg": "ogg", "audio/wav": "wav", "audio/webm": "weba",
  "video/mp4": "mp4", "video/quicktime": "mov",
  "text/plain": "txt"
};

const cabecalhos = { "Content-Type": "application/json" };
const resposta = (statusCode, corpo) =>
  ({ statusCode, headers: cabecalhos, body: JSON.stringify(corpo) });

function novoId() {
  const abc = "abcdefghijklmnopqrstuvwxyz0123456789";
  let s = "";
  for (let i = 0; i < 32; i++) s += abc[Math.floor(Math.random() * abc.length)];
  return s;
}

async function loja() {
  // O pacote é carregado aqui, e não no topo: sem blobs ligados no
  // site o import falha, e falhar no topo derruba a função inteira —
  // inclusive o GET de um arquivo que já existe.
  const { getStore } = await import("@netlify/blobs");
  return getStore(LOJA);
}

exports.handler = async (event, context) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: cabecalhos, body: "" };

  // ── devolver o arquivo ──
  if (event.httpMethod === "GET") {
    const id = String((event.queryStringParameters || {}).id || "");
    if (!/^[a-z0-9]{32}$/.test(id)) return resposta(400, { ok: false, erro: "id inválido" });
    try {
      const store = await loja();
      const r = await store.getWithMetadata(id, { type: "arrayBuffer" });
      if (!r || !r.data) return resposta(404, { ok: false, erro: "arquivo não encontrado" });
      const meta = r.metadata || {};
      return {
        statusCode: 200,
        headers: {
          "Content-Type": meta.tipo || "application/octet-stream",
          // inline para a professora ver a foto sem baixar; o nome
          // volta para quando ela escolher salvar
          "Content-Disposition": "inline; filename=\""
            + String(meta.nome || "arquivo").replace(/["\\]/g, "") + "\"",
          "Cache-Control": "private, max-age=3600"
        },
        body: Buffer.from(r.data).toString("base64"),
        isBase64Encoded: true
      };
    } catch (err) {
      console.error("entrega-arquivo GET:", err);
      return resposta(502, { ok: false, erro: "sem_armazenamento" });
    }
  }

  if (event.httpMethod !== "POST") return resposta(405, { ok: false, erro: "use POST" });

  // ── guardar o arquivo ──
  const usuario = context && context.clientContext && context.clientContext.user;
  if (!usuario || !usuario.email)
    return resposta(401, { ok: false, erro: "sem_sessao" });

  let corpo = {};
  try { corpo = JSON.parse(event.body || "{}"); } catch (e) {}
  const nome = String(corpo.nome || "arquivo").slice(0, 120);
  const tipo = String(corpo.tipo || "");
  const dados = String(corpo.dados || "");

  if (!TIPOS[tipo])
    return resposta(400, { ok: false, erro: "tipo_recusado", tipo: tipo });
  if (!dados) return resposta(400, { ok: false, erro: "sem_conteudo" });

  let bruto;
  try { bruto = Buffer.from(dados, "base64"); }
  catch (e) { return resposta(400, { ok: false, erro: "conteudo_ilegivel" }); }
  if (!bruto.length) return resposta(400, { ok: false, erro: "sem_conteudo" });
  if (bruto.length > LIMITE_BYTES)
    return resposta(413, { ok: false, erro: "grande_demais",
      limite: LIMITE_BYTES, tamanho: bruto.length });

  const id = novoId();
  try {
    const store = await loja();
    await store.set(id, bruto, {
      metadata: { nome, tipo, por: usuario.email, em: new Date().toISOString() }
    });
  } catch (err) {
    console.error("entrega-arquivo POST:", err);
    return resposta(502, { ok: false, erro: "sem_armazenamento" });
  }

  return resposta(200, { ok: true,
    url: "/.netlify/functions/entrega-arquivo?id=" + id,
    nome, tipo, tamanho: bruto.length });
};

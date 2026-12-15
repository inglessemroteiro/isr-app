// ════════════════════════════════════════════════════════════════
// TROCAR A SENHA PROVISÓRIA — o primeiro passo de quem entrou com a
// senha que a escola mandou pelo WhatsApp.
//
// A senha provisória vem marcada na conta (app_metadata.trocarSenha).
// A própria pessoa consegue trocar a senha dela pelo Identity, mas
// não consegue tirar essa marca: app_metadata só o administrador
// escreve. Por isso a troca passa por aqui, que troca a senha E tira
// a marca no mesmo pedido — senão a tela pediria a troca para sempre.
//
// Endereço:  POST /.netlify/functions/trocar-senha
// Corpo:     { "senha": "..." }
// Sessão:    o token de quem acabou de entrar (Authorization: Bearer …).
//            Só a própria conta é trocada: o id vem do token, nunca do
//            corpo.
// ════════════════════════════════════════════════════════════════

const MOTIVOS = ["sem_sessao", "senha_curta", "senha_provisoria",
  "identity_desligado", "identity_recusou", "erro_inesperado"];

const FORMATO_PROVISORIA = /^isr-[a-z0-9]{6}$/i;

function resposta(headers, status, corpo) {
  return { statusCode: status, headers, body: JSON.stringify(corpo) };
}

exports.handler = async (event, context) => {
  const headers = { "Content-Type": "application/json" };
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers, body: "" };
  if (event.httpMethod !== "POST") {
    return resposta(headers, 405, { ok: false, motivo: "erro_inesperado", erro: "use POST" });
  }

  const quem = context && context.clientContext && context.clientContext.user;
  const id = String((quem && quem.sub) || "");
  if (!id) {
    return resposta(headers, 401, { ok: false, motivo: "sem_sessao", erro: "Sem sessão." });
  }

  let corpo = {};
  try { corpo = JSON.parse(event.body || "{}"); } catch (e) {}
  const senha = String(corpo.senha || "");
  if (senha.length < 8) {
    return resposta(headers, 400, { ok: false, motivo: "senha_curta",
      erro: "A senha precisa ter pelo menos 8 caracteres." });
  }
  if (FORMATO_PROVISORIA.test(senha.trim())) {
    return resposta(headers, 400, { ok: false, motivo: "senha_provisoria",
      erro: "Esta é a senha provisória. Escolha uma sua." });
  }

  const ident = context && context.clientContext && context.clientContext.identity;
  if (!ident || !ident.url || !ident.token) {
    return resposta(headers, 500, { ok: false, motivo: "identity_desligado",
      erro: "Identity não está ativo neste site." });
  }

  try {
    const r = await fetch(ident.url + "/admin/users/" + encodeURIComponent(id), {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + ident.token },
      body: JSON.stringify({ password: senha,
        app_metadata: { trocarSenha: false, senhaTrocadaEm: new Date().toISOString() } })
    });
    if (!r.ok) {
      const t = await r.text().catch(() => "");
      console.error("trocar-senha · Identity", r.status, String(t).slice(0, 300));
      return resposta(headers, 502, { ok: false, motivo: "identity_recusou",
        erro: "O Identity respondeu " + r.status + "." });
    }
    return resposta(headers, 200, { ok: true });
  } catch (err) {
    console.error("trocar-senha erro:", err);
    return resposta(headers, 500, { ok: false, motivo: "erro_inesperado",
      erro: String((err && err.message) || err) });
  }
};

exports.MOTIVOS = MOTIVOS;

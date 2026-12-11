// O Drive diz por que recusou, e a tela repete o motivo certo.
//
// Toda recusa do Drive virava "confira se a pasta está compartilhada".
// A escola conferiu, a pasta estava certa, e a tela continuou dizendo a
// mesma coisa: o defeito era a CHAVE do Google, e a mensagem mandava
// procurar noutro lugar.
//
// Esta suíte chama a função do Netlify com respostas que o Google de
// fato devolve, e confere que cada uma vira a instrução certa.
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  process.env.GOOGLE_API_KEY = "chave-de-teste";
  delete require.cache[require.resolve("../netlify/functions/gravacoes-da-pasta.js")];
  const fn = require("../netlify/functions/gravacoes-da-pasta.js");
  const ctx = { clientContext: { user: { email: "equipe@exemplo.invalido" } } };

  const recusa = (status, error) => async () => ({
    ok: false, status, json: async () => ({ error })
  });
  const chamar = async (fetchFalso, q) => {
    global.fetch = fetchFalso;
    const r = await fn.handler({ queryStringParameters: q }, ctx);
    return JSON.parse(r.body).erro || "";
  };
  const RAIZ = { raiz: "1RaizDeTesteAAAAAAAA" };
  const UMA = { pasta: "1PastaDeTesteAAAAAAA" };

  const referer = await chamar(recusa(403, { code: 403, status: "PERMISSION_DENIED",
    message: "Requests from referer <empty> are blocked.",
    details: [{ reason: "API_KEY_HTTP_REFERRER_BLOCKED" }] }), RAIZ);
  T("chave limitada a sites diz para tirar a restrição", /Nenhuma/.test(referer) && /limitada a sites/.test(referer), referer);

  const desligada = await chamar(recusa(403, { code: 403,
    message: "Google Drive API has not been used in project 123 before or it is disabled.",
    errors: [{ reason: "accessNotConfigured" }] }), RAIZ);
  T("API desligada diz para ativar a Google Drive API", /Ativar/.test(desligada), desligada);

  const bloqueada = await chamar(recusa(403, { code: 403, status: "PERMISSION_DENIED",
    message: "Requests to this API drive.googleapis.com method are blocked.",
    details: [{ reason: "API_KEY_SERVICE_BLOCKED" }] }), RAIZ);
  T("chave sem a Drive API diz para incluí-la", /Restrições de API/.test(bloqueada), bloqueada);

  const invalida = await chamar(recusa(400, { code: 400, message: "API key not valid. Please pass a valid API key.",
    details: [{ reason: "API_KEY_INVALID" }] }), RAIZ);
  T("chave inválida diz que a chave não vale", /não é válida/.test(invalida), invalida);

  const sumiu = await chamar(recusa(404, { code: 404, message: "File not found: 1Raiz.",
    errors: [{ reason: "notFound" }] }), RAIZ);
  T("pasta não encontrada fala do compartilhamento", /qualquer pessoa com o link/.test(sumiu), sumiu);

  const outra = await chamar(recusa(500, { code: 500, message: "Backend Error" }), RAIZ);
  T("recusa desconhecida mostra o que o Google disse", /500/.test(outra) && /Backend Error/.test(outra), outra);

  const naPastaUnica = await chamar(recusa(403, { code: 403, status: "PERMISSION_DENIED",
    message: "Requests from referer <empty> are blocked.",
    details: [{ reason: "API_KEY_HTTP_REFERRER_BLOCKED" }] }), UMA);
  T("a busca de uma pasta só também diz o motivo", /limitada a sites/.test(naPastaUnica), naPastaUnica);

  T("nenhuma das mensagens manda conferir o compartilhamento à toa",
    [referer, desligada, bloqueada, invalida].every((m) => !/compartilhada/.test(m)), "");

  // ── PELO BANCO CENTRAL ──────────────────────────────────────
  //
  // A chave de API não lista pasta que é só "com o link"; o Apps Script
  // do banco central roda com a conta da escola e lê. Com ISR_BASE_URL
  // configurado, a leitura passa por ele.
  console.log("\n— pelo banco central —");
  process.env.ISR_BASE_URL = "https://script.exemplo.invalido/exec";
  process.env.ISR_BASE_CHAVE = "segredo-de-teste";
  delete require.cache[require.resolve("../netlify/functions/gravacoes-da-pasta.js")];
  const fn2 = require("../netlify/functions/gravacoes-da-pasta.js");
  let pedido = "";
  const base = (corpo) => async (url) => { pedido = url; return { ok: true, status: 200, json: async () => corpo }; };
  const chamar2 = async (f, q) => {
    global.fetch = f;
    const r = await fn2.handler({ queryStringParameters: q }, ctx);
    return { status: r.statusCode, corpo: JSON.parse(r.body) };
  };
  const pastas = [{ id: "p1", nome: "Basic (A1) MON 7h BR| 11h NL Group Session",
    arquivos: [{ id: "f1", nome: "x - 2026/10/26 07:00", link: "https://drive.google.com/file/d/f1/view" }] }];
  const certo = await chamar2(base({ ok: true, raiz: "r", pastas }), RAIZ);
  T("a pasta geral vem do banco central", certo.corpo.ok && certo.corpo.pastas.length === 1, certo);
  T("pedindo a ação certa, com a raiz e a chave do sistema",
    /action=pastasDeGravacao/.test(pedido) && /raiz=1RaizDeTeste/.test(pedido) && /chave=segredo-de-teste/.test(pedido), pedido);
  T("a chave do Google não é usada", !/key=chave-de-teste/.test(pedido), pedido);

  const uma = await chamar2(base({ ok: true, pasta: "x", arquivos: [] }), UMA);
  T("a busca de uma pasta só também vai pelo banco central",
    uma.corpo.ok && /pasta=1PastaDeTeste/.test(pedido), pedido);

  const antigo = await chamar2(base({ ok: true, servico: "ISR Banco Central", versao: "2026.11.10-a" }), RAIZ);
  T("o script antigo, que não conhece a ação, pede para publicar a versão nova",
    !antigo.corpo.ok && /Nova versão/.test(antigo.corpo.erro), antigo.corpo);

  const recusou = await chamar2(base({ ok: false, error: "o Drive recusou: Access denied" }), RAIZ);
  T("a recusa do Drive dentro do script chega à tela", /Access denied/.test(recusou.corpo.erro), recusou.corpo);

  const caiu = await chamar2(async () => { throw new Error("rede"); }, RAIZ);
  T("banco central fora do ar diz isso", /não respondeu/.test(caiu.corpo.erro), caiu.corpo);

  fim();
})();

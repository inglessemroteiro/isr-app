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

  fim();
})();

// A função que recebe o aviso do Zapier ("o vídeo chegou ao YouTube").
//
// O QUE ACONTECEU
//
// O banco central do site ainda estava numa versão antiga, que não
// conhece a ação e responde a ficha dele: { ok: true, servico: … }. A
// função lia esse "ok" e dizia ao Zapier que tinha guardado — e nada
// tinha sido guardado. Os vídeos subiam e nunca chegavam às aulas.
//
// O QUE ESTA SUÍTE GUARDA
//
//   — banco antigo: a função responde 503, com a versão do banco;
//   — banco novo que guardou: 200;
//   — banco novo que recusou o código: 409;
//   — pedido malformado: 400, sem chamar o banco.
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  process.env.ISR_BASE_URL = "https://banco.exemplo/exec";
  process.env.ISR_BASE_CHAVE = "chave-de-teste";
  const fn = require("../netlify/functions/gravacao-no-youtube.js");
  let chamadas = 0, resposta = null;
  global.fetch = async () => { chamadas++; return { json: async () => resposta }; };
  const pedido = { httpMethod: "GET", queryStringParameters: {
    arquivo: "1ArquivoDoDriveXXXXXXXXX", video: "AbCdEfGhIjK", token: "a".repeat(32) } };

  resposta = { ok: true, servico: "ISR Banco Central", versao: "2026.12.11-a" };
  let r = await fn.handler(pedido);
  T("banco antigo não vira sucesso falso", r.statusCode === 503, r);
  T("e a resposta diz a versão do banco", JSON.parse(r.body).versaoDoBanco === "2026.12.11-a", r.body);

  resposta = { ok: true, arquivo: "1ArquivoDoDriveXXXXXXXXX", video: "AbCdEfGhIjK", trocadas: 2 };
  r = await fn.handler(pedido);
  T("banco novo que guardou responde 200", r.statusCode === 200, r);

  resposta = { ok: false, error: "código de uso único não confere" };
  r = await fn.handler(pedido);
  T("código que não confere responde 409", r.statusCode === 409, r);

  const antes = chamadas;
  r = await fn.handler({ httpMethod: "GET", queryStringParameters: { arquivo: "x", video: "y", token: "z" } });
  T("pedido malformado responde 400 sem chamar o banco", r.statusCode === 400 && chamadas === antes, r);
  fim();
})();

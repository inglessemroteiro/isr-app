// A busca na pasta do Drive vai com a sessão de quem está pedindo.
//
// O QUE A ESCOLA PEDIU
//
// A função que lê a pasta do Drive exige a sessão da equipe aberta:
// é a mesma regra do arquivo que a aluna manda com a tarefa. A tela
// chamava o fetch direto, sem o cabeçalho de identidade, e a função
// respondia "sessão necessária" a quem estava logada havia horas. A
// escola colou o endereço da pasta e levou essa resposta, sem ter o
// que fazer com ela.
//
// chamarFuncao é quem anexa o token. Quem chama função do Netlify a
// partir de uma tela de gestão passa por ele.
//
// O QUE ESTA SUÍTE GUARDA
//
//   — a chamada carrega o cabeçalho Authorization;
//   — o endereço da pasta vai na busca, e não no corpo, porque é um
//     GET;
//   — "sessão necessária" vira uma frase que diz o que fazer.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const ctx = await P.novoContexto(b, {
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] }
  });
  // guarda um token de mentira, como o de quem entrou no sistema
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("isr_gestao_token", JSON.stringify({
        access: "token-de-teste", refresh: "",
        vence: Date.now() + 3600000
      }));
    } catch (e) {}
  });
  const pedidos = [];
  await ctx.route("**/.netlify/functions/gravacoes-da-pasta*", (r) => {
    const req = r.request();
    pedidos.push({ url: req.url(), metodo: req.method(),
      auth: req.headers()["authorization"] || "" });
    r.fulfill({ status: 200, contentType: "application/json",
      body: JSON.stringify({ ok: true, pasta: "1AAA", arquivos: [] }) });
  });
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(P.endereco("ISR - Gravacoes v3.dc.html"));
  await p.waitForTimeout(2800);
  // a tela lê sozinha a pasta geral ao abrir; a busca de UMA pasta,
  // colada à mão, fica atrás deste botão
  await p.click("button:has-text('colar a pasta de uma turma à mão')");
  await p.waitForTimeout(300);

  const LINK = "https://drive.google.com/drive/folders/1PastaDeTesteAAAAAAAA";
  const procurar = async () => {
    await p.evaluate((link) => {
      const i = [...document.querySelectorAll("input")]
        .filter((x) => /drive\.google\.com/.test(x.placeholder || ""))[0];
      if (!i) return;
      const set = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype, "value").set;
      set.call(i, link);
      i.dispatchEvent(new Event("input", { bubbles: true }));
      i.value = link;
    }, LINK);
    await p.evaluate(() => {
      const bt = [...document.querySelectorAll("button")]
        .filter((x) => /Procurar as grava/.test(x.textContent || ""))[0];
      if (bt) bt.click();
    });
    await p.waitForTimeout(1500);
  };
  await procurar();

  console.log("— a chamada vai com a sessão —");
  const daPasta = pedidos.filter((x) => /[?&]pasta=/.test(x.url));
  T("a função foi chamada", daPasta.length === 1, pedidos);
  T("com o cabeçalho de identidade",
    !!daPasta[0] && /^Bearer .+/.test(daPasta[0].auth), daPasta[0]);
  T("é um GET", !!daPasta[0] && daPasta[0].metodo === "GET", daPasta[0]);
  T("e a pasta vai no endereço",
    !!daPasta[0] && daPasta[0].url.indexOf(encodeURIComponent(LINK)) > 0,
    daPasta[0] && daPasta[0].url);

  console.log("\n— sessão vencida diz o que fazer —");
  await p.unroute("**/.netlify/functions/gravacoes-da-pasta*");
  await ctx.route("**/.netlify/functions/gravacoes-da-pasta*", (r) =>
    r.fulfill({ status: 401, contentType: "application/json",
      body: JSON.stringify({ ok: false, erro: "sessão necessária" }) }));
  await procurar();
  const aviso = await p.evaluate(() => {
    const t = document.body.innerText;
    const l = t.split("\n").map((x) => x.trim()).filter(Boolean);
    return l.filter((x) => /sess[ãa]o/i.test(x)).join(" | ");
  });
  T("o aviso diz para entrar de novo",
    /entre de novo/i.test(aviso), aviso);
  T("e não repete o 'sessão necessária' da função",
    !/sess[ãa]o necess/i.test(aviso), aviso);

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 2));
  await b.close();
  fim();
})();

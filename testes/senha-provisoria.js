// A senha provisória: a escola gera, a pessoa troca.
//
// O link por e-mail é o caminho bom, mas é um caminho só: se o e-mail
// não chega, a pessoa não entra. A Gabi pediu uma senha padrão para
// todo mundo, trocada no primeiro acesso. Uma senha comum, num
// repositório público, deixa qualquer um que saiba um e-mail entrar no
// lugar da dona dele — e, no caso da equipe, na gestão inteira. Então
// a senha é provisória e DIFERENTE para cada pessoa: gerada na ficha,
// mandada pelo WhatsApp, trocada antes de qualquer outra coisa.
//
// O que esta suíte guarda:
//   — só gestora, operação e comercial geram; senha de quem é da
//     Equipe, só a gestora;
//   — só para e-mail que está numa ficha da escola;
//   — cada senha é sorteada (nada fixo no código) e a conta sai
//     marcada para troca;
//   — a troca tira a marca, troca a senha da PRÓPRIA conta e recusa a
//     provisória como senha nova;
//   — na porta (aluna.html e gestao.html), quem entra com a provisória
//     para na tela de troca, e a sessão só é guardada depois dela;
//   — quem entra com a senha dela segue direto, sem tela nova;
//   — na ficha, o botão mostra a senha e o WhatsApp leva a mensagem.
const path = require("path");
const { chromium } = require("playwright");
const P = require("./preparar.js");

process.env.ISR_BASE_URL = "https://base.teste.local/exec";
delete process.env.ISR_EQUIPE_EMAILS;
const gerar = require(path.join(__dirname, "..", "netlify", "functions", "senha-provisoria.js"));
const trocar = require(path.join(__dirname, "..", "netlify", "functions", "trocar-senha.js"));

const IDENT = { url: "https://x.netlify/identity", token: "tk" };
const EQUIPE = [
  { email: "gabi@teste.local", papeis: ["gestora"] },
  { email: "carla@teste.local", papeis: ["comercial", "professora"] },
  { email: "prof@teste.local", papeis: ["professora"] }
];
const ALUNA = { email: "bia@teste.local", status: "aluna", turma: "t1" };

function chamar(fn, corpo, contexto) {
  return fn.handler({ httpMethod: "POST", headers: {}, body: JSON.stringify(corpo) },
    contexto || {});
}
function resposta(r) {
  let d = {};
  try { d = JSON.parse(r.body); } catch (e) {}
  return { status: r.statusCode, d };
}
function como(email, sub) {
  return { clientContext: { identity: IDENT, user: { email, sub: sub || "id-" + email } } };
}
function montarRede(conta) {
  const feito = { criou: null, mudou: null, url: "" };
  global.fetch = function (url, init) {
    const u = String(url);
    const metodo = (init && init.method) || "GET";
    if (u.indexOf("/admin/users") >= 0 && metodo === "PUT") {
      feito.url = u; feito.mudou = JSON.parse(init.body);
      return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve("{}") });
    }
    if (u.indexOf("/admin/users") >= 0 && metodo === "POST") {
      feito.criou = JSON.parse(init.body);
      return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve("{}") });
    }
    if (u.indexOf("/admin/users") >= 0) {
      return Promise.resolve({ ok: true, status: 200,
        json: () => Promise.resolve({ users: conta ? [conta] : [] }) });
    }
    // a base: devolve a ficha do e-mail pedido
    const pedido = JSON.parse((init && init.body) || "{}");
    const pessoa = pedido.email === ALUNA.email ? ALUNA : null;
    return Promise.resolve({ ok: true, status: 200,
      json: () => Promise.resolve({ ok: true, data: { equipe: EQUIPE, pessoa } }) });
  };
  return feito;
}

(async () => {
  const { T, fim } = P.placar();

  console.log("— quem gera —");
  montarRede(null);
  let r = resposta(await chamar(gerar, { email: ALUNA.email }, {}));
  T("sem sessão, ninguém gera", r.status === 401 && r.d.motivo === "sem_sessao", r);
  r = resposta(await chamar(gerar, { email: ALUNA.email }, como("prof@teste.local")));
  T("professora não gera", r.status === 401 && r.d.motivo === "sem_permissao" && !r.d.senha, r);
  r = resposta(await chamar(gerar, { email: ALUNA.email }, como("estranha@teste.local")));
  T("quem não é da Equipe não gera", r.status === 401 && r.d.motivo === "fora_da_equipe", r);
  r = resposta(await chamar(gerar, { email: "prof@teste.local" }, como("carla@teste.local")));
  T("comercial não gera senha de quem é da Equipe",
    r.status === 403 && r.d.motivo === "so_gestora" && !r.d.senha, r);
  r = resposta(await chamar(gerar, { email: "ninguem@teste.local" }, como("gabi@teste.local")));
  T("e-mail fora das fichas da escola não ganha conta",
    r.status === 404 && r.d.motivo === "fora_da_base", r);

  console.log("\n— a senha que sai —");
  let rede = montarRede(null);
  r = resposta(await chamar(gerar, { email: ALUNA.email }, como("carla@teste.local")));
  T("comercial gera para uma aluna", r.status === 200 && r.d.ok, r);
  T("no formato provisório", /^isr-[a-z2-9]{6}$/.test(r.d.senha || ""), r.d);
  T("sem conta ainda, a conta é criada já confirmada e marcada para troca",
    rede.criou && rede.criou.email === ALUNA.email && rede.criou.confirm === true
      && rede.criou.password === r.d.senha && rede.criou.app_metadata.trocarSenha === true, rede.criou);
  const vistas = {};
  for (let i = 0; i < 20; i++) {
    montarRede(null);
    const x = resposta(await chamar(gerar, { email: ALUNA.email }, como("gabi@teste.local")));
    vistas[x.d.senha] = 1;
  }
  T("cada pedido sorteia uma senha diferente", Object.keys(vistas).length === 20, Object.keys(vistas).length);

  rede = montarRede({ id: "u-bia", email: ALUNA.email });
  r = resposta(await chamar(gerar, { email: ALUNA.email }, como("gabi@teste.local")));
  T("com conta, a senha dela é trocada e a conta marcada",
    r.d.ok && /\/admin\/users\/u-bia$/.test(rede.url) && rede.mudou.password === r.d.senha
      && rede.mudou.app_metadata.trocarSenha === true && rede.mudou.confirm === true, rede);
  rede = montarRede({ id: "u-prof", email: "prof@teste.local" });
  r = resposta(await chamar(gerar, { email: "prof@teste.local" }, como("gabi@teste.local")));
  T("a gestora gera para quem é da Equipe", r.d.ok && rede.mudou && rede.mudou.password === r.d.senha, r);

  const fonte = require("fs").readFileSync(path.join(__dirname, "..", "netlify", "functions",
    "senha-provisoria.js"), "utf8");
  T("nenhuma senha fixa no código", !/isr2026/i.test(fonte), "");

  console.log("\n— a troca —");
  rede = montarRede(null);
  r = resposta(await chamar(trocar, { senha: "minha-senha-boa" }, {}));
  T("sem sessão, não troca", r.status === 401, r);
  r = resposta(await chamar(trocar, { senha: "curta" }, como("bia@teste.local", "u-bia")));
  T("senha curta é recusada", r.status === 400 && r.d.motivo === "senha_curta", r);
  r = resposta(await chamar(trocar, { senha: "isr-ab3k9m" }, como("bia@teste.local", "u-bia")));
  T("a provisória não vira a definitiva", r.status === 400 && r.d.motivo === "senha_provisoria", r);
  r = resposta(await chamar(trocar, { senha: "minha-senha-boa", id: "u-outra" },
    como("bia@teste.local", "u-bia")));
  T("troca a senha da própria conta e tira a marca",
    r.d.ok && /\/admin\/users\/u-bia$/.test(rede.url) && rede.mudou.password === "minha-senha-boa"
      && rede.mudou.app_metadata.trocarSenha === false, rede);

  // ── a porta ──
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const erros = [];
  async function porta(arquivo, comProvisoria) {
    const ctx = await P.novoContexto(b, { contexto: { viewport: { width: 520, height: 900 } } });
    const visto = { troca: null, tokens: [] };
    await ctx.route("**/.netlify/identity/**", (rt) => {
      const q = rt.request();
      const u = q.url();
      if (u.indexOf("/settings") >= 0) return rt.fulfill({ status: 200, contentType: "application/json", body: "{}" });
      if (u.indexOf("/token") >= 0) {
        const corpo = q.postData() || "";
        const nova = corpo.indexOf("password=nova-senha-123") >= 0;
        visto.tokens.push(nova ? "nova" : "velha");
        return rt.fulfill({ status: 200, contentType: "application/json",
          body: JSON.stringify({ access_token: nova ? "tk-nova" : "tk-velha",
            refresh_token: "rf", expires_in: 3600 }) });
      }
      if (u.indexOf("/user") >= 0) {
        const tk = q.headers()["authorization"] || "";
        return rt.fulfill({ status: 200, contentType: "application/json",
          body: JSON.stringify({ email: "x@teste.local",
            app_metadata: { trocarSenha: comProvisoria && tk.indexOf("tk-velha") >= 0 } }) });
      }
      return rt.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });
    await ctx.route("**/.netlify/functions/trocar-senha", (rt) => {
      visto.troca = { corpo: JSON.parse(rt.request().postData() || "{}"),
        auth: rt.request().headers()["authorization"] || "" };
      return rt.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => erros.push(arquivo + ": " + String(e).slice(0, 200)));
    await p.goto(P.endereco(arquivo));
    await p.waitForTimeout(2200);
    return { ctx, p, visto };
  }
  const telaVisivel = (p) => p.evaluate(() => [...document.querySelectorAll(".tela")]
    .filter((t) => getComputedStyle(t).display !== "none").map((t) => t.id));
  const temSessao = (p) => p.evaluate(() => !!localStorage.getItem("isr_gestao_token")
    && localStorage.getItem("isr_gestao_token").indexOf("tk-") >= 0);

  console.log("\n— a porta das alunas —");
  let { ctx, p, visto } = await porta("aluna.html", true);
  const email = await p.evaluate(() => {
    localStorage.removeItem("isr_gestao_token");
    const a = window.ISRCRM.getPessoas().filter((x) => x.status === "aluna" && x.email && x.turma)[0];
    return a.email;
  });
  await p.evaluate((e) => {
    window.mostrar("telaLogin");
    document.getElementById("loginEmail").value = e;
    document.getElementById("loginSenha").value = "isr-ab3k9m";
    window.fazerLogin();
  }, email);
  await p.waitForTimeout(900);
  T("quem entra com a provisória para na tela de troca",
    (await telaVisivel(p)).indexOf("telaTrocar") >= 0, await telaVisivel(p));
  T("e a sessão ainda não foi guardada", !(await temSessao(p)), "");
  await p.evaluate(() => {
    document.getElementById("trocarSenha1").value = "nova-senha-123";
    document.getElementById("trocarSenha2").value = "outra-coisa-12";
    window.trocarSenhaProvisoria();
  });
  await p.waitForTimeout(400);
  T("senhas diferentes não seguem", visto.troca === null
    && /não são iguais/.test(await p.textContent("#trocarErro")), "");
  await p.evaluate(() => {
    document.getElementById("trocarSenha2").value = "nova-senha-123";
    window.trocarSenhaProvisoria();
  });
  await p.waitForTimeout(2500);
  T("a troca vai com o token de quem entrou",
    visto.troca && visto.troca.auth === "Bearer tk-velha" && visto.troca.corpo.senha === "nova-senha-123", visto.troca);
  T("e entra de novo com a senha nova", visto.tokens.indexOf("nova") >= 0, visto.tokens);
  T("e a aluna segue para a área dela", /Aluna%20v4|Aluna v4/.test(p.url()), p.url());
  await ctx.close();

  ({ ctx, p, visto } = await porta("aluna.html", false));
  await p.evaluate((e) => {
    localStorage.removeItem("isr_gestao_token");
    window.mostrar("telaLogin");
    document.getElementById("loginEmail").value = e;
    document.getElementById("loginSenha").value = "a-senha-dela";
    window.fazerLogin();
  }, email);
  await p.waitForTimeout(2500);
  T("quem entra com a senha dela segue direto, sem troca",
    visto.troca === null && /Aluna%20v4|Aluna v4/.test(p.url()), p.url());
  await ctx.close();

  console.log("\n— a porta da equipe —");
  ({ ctx, p, visto } = await porta("gestao.html", true));
  await p.evaluate(() => {
    document.getElementById("email").value = "gabisouza.prof@gmail.com";
    document.getElementById("senha").value = "isr-ab3k9m";
    window.entrar();
  });
  await p.waitForTimeout(900);
  const naGestao = await p.evaluate(() => [...document.querySelectorAll(".tela")]
    .filter((t) => t.classList.contains("ativa")).map((t) => t.id));
  T("a gestão também para na tela de troca", naGestao.indexOf("telaTrocar") >= 0, naGestao);
  T("sem abrir a sessão antes", !(await temSessao(p)), "");
  await p.evaluate(() => {
    document.getElementById("trocarSenha1").value = "nova-senha-123";
    document.getElementById("trocarSenha2").value = "nova-senha-123";
    window.trocarSenhaProvisoria();
  });
  await p.waitForTimeout(2500);
  T("depois da troca, a gestão abre", visto.troca && /central/i.test(p.url()), p.url());
  await ctx.close();

  console.log("\n— na ficha —");
  ctx = await P.novoContexto(b, { contexto: { viewport: { width: 1280, height: 1400 } },
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] } });
  let pedido = null;
  await ctx.route("**/.netlify/functions/senha-provisoria", (rt) => {
    pedido = JSON.parse(rt.request().postData() || "{}");
    return rt.fulfill({ status: 200, contentType: "application/json",
      body: JSON.stringify({ ok: true, email: pedido.email, senha: "isr-k7m2pq", criouConta: false }) });
  });
  p = await ctx.newPage();
  p.on("pageerror", (e) => erros.push("perfil: " + String(e).slice(0, 200)));
  p.on("dialog", (d) => d.accept());
  await p.goto(P.endereco("ISR - Alunas v3.dc.html"));
  await p.waitForTimeout(2000);
  const alvo = await p.evaluate(() => {
    const a = window.ISRCRM.getPessoas().filter((x) => x.status === "aluna" && x.email && x.turma)[0];
    return { id: a.id, email: a.email };
  });
  await p.goto(P.endereco("ISR - Perfil v3.dc.html") + "?id=" + alvo.id);
  await p.waitForTimeout(3000);
  // o convite e a conta moram na seção Aulas, junto do app
  await p.evaluate(() => {
    const e = [...document.querySelectorAll("button.pf-sec-cab")]
      .filter((x) => /^Aulas/.test(x.textContent.trim()))[0];
    if (e && e.getAttribute("aria-expanded") !== "true") e.click();
  });
  await p.waitForTimeout(1200);
  const clicou = await p.evaluate(() => {
    const e = [...document.querySelectorAll("button, span")].filter((x) => x.textContent.trim() === "Gerar senha provisória")[0];
    if (e) { e.click(); return true; }
    return false;
  });
  T("a ficha da aluna tem o botão", clicou, "");
  await p.waitForTimeout(1500);
  const tela = await p.evaluate(() => {
    const zap = [...document.querySelectorAll("a")].filter((x) => /Mandar pelo WhatsApp/.test(x.textContent))[0];
    return { texto: document.body.innerText.indexOf("isr-k7m2pq") >= 0, zap: zap ? zap.href : "" };
  });
  T("pede para o e-mail da ficha", pedido && pedido.email === alvo.email.toLowerCase(), pedido);
  T("e mostra a senha", tela.texto, tela);
  T("e o WhatsApp leva a senha e o e-mail",
    /wa\.me/.test(tela.zap) && decodeURIComponent(tela.zap).indexOf("isr-k7m2pq") >= 0
      && decodeURIComponent(tela.zap).indexOf(alvo.email.toLowerCase()) >= 0, tela.zap.slice(0, 200));

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 3));
  await b.close();
  fim();
})();

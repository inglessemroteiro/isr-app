// O papel acrescentado na Equipe chega à pessoa, e a visão da aluna
// fica no "ver como".
//
// O QUE ESTA SUÍTE GUARDA
//
// 1 · A SESSÃO NÃO PODE ENVELHECER
//
// A sessão guardava os papéis do MOMENTO DO LOGIN. Acrescentar um
// papel a alguém na tela Equipe não mudava nada para ela: a Carla
// ganhou "comercial", continuou vendo só o Painel do professor, e não
// havia nada na tela que explicasse por quê. A única saída era sair e
// entrar de novo, e ninguém tinha como saber disso.
//
// 2 · A VISÃO DA ALUNA
//
// O "ver como" troca os olhos da gestora pelos de outra pessoa da
// equipe. A aluna é outro caso: o app dela é outro endereço, então o
// cartão abre em aba nova — e abre a LISTA, porque trocar de aluna é o
// que a gestora vem fazer quando alguma relata um problema.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });

  // ── o papel novo ─────────────────────────────────────────────
  console.log("— o papel acrescentado chega sem sair e entrar —");
  const ctx = await P.novoContexto(b, {
    contexto: { viewport: { width: 1280, height: 1200 } },
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"],
      email: "gestora@exemplo.teste" }
  });
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 220)));
  await p.goto(P.endereco("ISR - Central v3.dc.html"));
  await p.waitForTimeout(3000);

  // uma pessoa só com o papel de professora, e a sessão dela
  const cen = await p.evaluate(() => {
    const C = window.ISRCRM;
    const m = C.equipeLista().filter((x) => (x.papeis || []).indexOf("professora") >= 0
      && (x.papeis || []).indexOf("comercial") < 0)[0]
      || C.equipeLista()[0];
    C.updateEquipe(m.id, { papeis: ["professora"], email: "prof@exemplo.teste" });
    // é assim que o portão grava a sessão: uma fotografia do cadastro
    localStorage.setItem("isr_gestao_user", JSON.stringify({
      email: "prof@exemplo.teste", perfil: "professora",
      nome: m.nome, papeis: ["professora"] }));
    return { id: m.id, nome: m.nome };
  });
  await p.reload();
  await p.waitForTimeout(2600);

  const soProfessora = await p.evaluate(() => {
    const itens = [...document.querySelectorAll("#isr-shell a[href]")]
      .map((a) => a.textContent.trim());
    return { itens, temImportar: itens.some((t) => /Importar/.test(t)) };
  });
  T("o menu tem destinos para conferir", soProfessora.itens.length > 0,
    soProfessora.itens.slice(0, 8));
  T("com um papel só, a pessoa não vê Importar",
    !soProfessora.temImportar, soProfessora.itens.slice(0, 8));

  // a gestora acrescenta "comercial" — sem que a pessoa saia e entre
  const ganhou = await p.evaluate((c) => {
    const C = window.ISRCRM;
    C.updateEquipe(c.id, { papeis: ["professora", "comercial"] });
    const antes = JSON.parse(localStorage.getItem("isr_gestao_user"));
    const depois = C.atualizarPapeisDaSessao();
    return { antes: antes.papeis, depois: depois ? depois.papeis : null,
      perfil: depois ? depois.perfil : "" };
  }, cen);
  T("a sessão relê o cadastro e recebe o papel novo",
    (ganhou.depois || []).indexOf("comercial") >= 0, ganhou);
  T("e o perfil passa a ser o do papel mais alto",
    ganhou.perfil === "comercial", ganhou);

  await p.waitForTimeout(900);
  const agoraVe = await p.evaluate(() => {
    const itens = [...document.querySelectorAll("#isr-shell a[href]")]
      .map((a) => a.textContent.trim());
    return { itens, temImportar: itens.some((t) => /Importar/.test(t)) };
  });
  T("e o menu se redesenha com Importar, sem recarregar a página",
    agoraVe.temImportar, agoraVe.itens.slice(0, 14));

  // tirar o papel também chega
  const perdeu = await p.evaluate((c) => {
    const C = window.ISRCRM;
    C.updateEquipe(c.id, { papeis: ["professora"] });
    const depois = C.atualizarPapeisDaSessao();
    return { papeis: depois ? depois.papeis : null };
  }, cen);
  T("tirar o papel também chega à sessão",
    (perdeu.papeis || []).indexOf("comercial") < 0, perdeu);

  // quem não está mais na equipe NÃO é desligado por esta função:
  // tirar o acesso no meio do trabalho é outra decisão
  const sumiu = await p.evaluate(() => {
    const C = window.ISRCRM;
    localStorage.setItem("isr_gestao_user", JSON.stringify({
      email: "ninguem@exemplo.teste", perfil: "comercial",
      nome: "Ninguém Teste", papeis: ["comercial"] }));
    const r = C.atualizarPapeisDaSessao();
    const u = C.gestaoUser();
    return { devolveu: r, continua: u ? u.perfil : "" };
  });
  T("e-mail fora da equipe não desliga a sessão em silêncio",
    sumiu.devolveu === null && sumiu.continua === "comercial", sumiu);

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 2));
  await ctx.close();

  // ── a visão da aluna, no "ver como" ──────────────────────────
  console.log("\n— a visão da aluna fica no ver como —");
  const ctx2 = await P.novoContexto(b, {
    contexto: { viewport: { width: 1280, height: 1200 } },
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"],
      email: "gestora@exemplo.teste" }
  });
  const p2 = await ctx2.newPage();
  const erros2 = []; p2.on("pageerror", (e) => erros2.push(String(e).slice(0, 220)));
  await p2.goto(P.endereco("ISR - Central v3.dc.html"));
  await p2.waitForTimeout(3000);

  const cartao = await p2.evaluate(() => {
    const bt = document.getElementById("isr-shell-ver-aluna");
    return { tem: !!bt, texto: bt ? bt.innerText.replace(/\s+/g, " ") : "",
      listaAntes: !!document.getElementById("isr-shell-alunas") };
  });
  T("o \"ver como\" tem o cartão da aluna", cartao.tem, cartao);
  T("dizendo que ainda não há uma escolhida",
    /escolher/.test(cartao.texto), cartao);
  // a lista só existe depois de aberta: controle escondido no DOM
  // ainda é controle
  T("e a lista não existe antes de ser aberta", !cartao.listaAntes, cartao);

  const abriu = await p2.evaluate(() => {
    const bt = document.getElementById("isr-shell-ver-aluna");
    if (bt) bt.click();
    const lista = document.getElementById("isr-shell-alunas");
    const nomes = [...document.querySelectorAll(".isr-shell-aluna")]
      .map((x) => x.textContent.trim());
    return { tem: !!lista, quantas: nomes.length, primeiras: nomes.slice(0, 3) };
  });
  T("o cartão abre a lista de alunas", abriu.tem, abriu);
  T("com mais de uma aluna para escolher", abriu.quantas > 1, abriu);
  T("em ordem alfabética",
    abriu.primeiras.join("|") === abriu.primeiras.slice().sort().join("|"), abriu);

  const escolheu = await p2.evaluate(() => {
    const C = window.ISRCRM;
    const primeira = document.querySelectorAll(".isr-shell-aluna")[0];
    const nome = primeira ? primeira.textContent.trim() : "";
    // o clique abre aba nova; aqui só se confere o que ele guarda
    const abertas = [];
    const original = window.open;
    window.open = (u) => { abertas.push(u); return null; };
    if (primeira) primeira.click();
    window.open = original;
    const guardada = C.verComoAluna();
    return { nome, abertas, guardada: guardada ? guardada.nome : "",
      listaFechou: !document.getElementById("isr-shell-alunas") };
  });
  T("escolher uma aluna abre o app dela",
    escolheu.abertas.length === 1
    && /Aluna%20v4\.dc\.html\?id=/.test(escolheu.abertas[0] || ""), escolheu);
  T("e guarda qual foi, para voltar à mesma",
    escolheu.guardada === escolheu.nome, escolheu);
  T("a lista fecha depois da escolha", escolheu.listaFechou, escolheu);

  await p2.reload();
  await p2.waitForTimeout(2600);
  const lembrou = await p2.evaluate(() => {
    const bt = document.getElementById("isr-shell-ver-aluna");
    return { texto: bt ? bt.innerText.replace(/\s+/g, " ") : "" };
  });
  T("e o cartão passa a mostrar o nome dela",
    lembrou.texto.indexOf(escolheu.nome) >= 0, lembrou);

  // aluna que saiu da escola deixa de valer sozinha
  const saiu = await p2.evaluate(() => {
    const C = window.ISRCRM;
    const a = C.verComoAluna();
    C.updateLead(a.id, { status: "ex-aluna" });
    return { depois: C.verComoAluna() };
  });
  T("aluna que saiu da escola deixa de ser a escolhida",
    saiu.depois === null, saiu);

  T("nenhum erro de JavaScript no ver como", erros2.length === 0, erros2.slice(0, 2));

  await b.close();
  fim();
})();

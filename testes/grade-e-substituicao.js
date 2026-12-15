// A grade da chamada na turma e o aceite de substituição no painel.
//
// Dez/2026: a aba Chamadas da turma virou uma grade — alunas nas
// linhas, aulas do ciclo nas colunas — e a professora marca P, A, F
// ou J direto nela; a data no topo se abre para trocar, também para
// trás. No painel, os pedidos de substituição das colegas aparecem
// com "Aceitar".
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const erros = [];
  const AGORA = new Date("2026-12-15T21:00:00Z");
  const SHOTS = process.env.SHOTS || "";

  const abrir = async (tela, gestao) => {
    const ctx = await P.novoContexto(b, { gestao,
      contexto: { viewport: { width: 1280, height: 1100 }, timezoneId: "America/Sao_Paulo" } });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => erros.push(tela + ": " + String(e).slice(0, 220)));
    await p.clock.setFixedTime(AGORA);
    await p.goto(P.endereco(tela));
    await p.waitForTimeout(3000);
    return { ctx, p };
  };

  console.log("— a grade da chamada —");
  let { ctx, p } = await abrir("ISR - Painel v3.dc.html",
    { nome: "Carla", perfil: "professora", papeis: ["professora"] });
  const u = await p.evaluate(() => {
    const C = window.ISRCRM;
    const t = C.turmasLista().filter((x) => x.teacher === "Carla"
      && C.alunasDaTurma(x.nivel + " · " + x.turma).length > 0)[0];
    return { id: t.id, L: t.nivel + " · " + t.turma };
  });
  await p.goto(P.endereco("ISR - Turma v3.dc.html") + "?id=" + u.id + "&sub=chamadas");
  await p.waitForTimeout(3000);
  const nDatas = await p.locator(".isr-grade-data").count();
  const nCel = await p.locator(".isr-grade-celula").count();
  T("a grade tem datas nas colunas", nDatas >= 3, nDatas);
  T("e uma célula de presença por aluna e aula já passada", nCel >= 2, nCel);
  if (SHOTS) await p.screenshot({ path: SHOTS + "/grade.png" });
  // marcar F na primeira célula
  const alvo = await p.evaluate(() => document.querySelector(".isr-grade-celula").getAttribute("aria-label"));
  await p.locator(".isr-grade-celula").first().selectOption("falta");
  await p.waitForTimeout(800);
  const ch = await p.evaluate(([L]) => {
    const C = window.ISRCRM;
    return C.chamadasDaTurma(L).map((c) => Object.values(c.presencas || {}).map(C.estadoPresenca)).flat();
  }, [u.L]);
  T("marcar F na grade grava falta na chamada", ch.indexOf("falta") >= 0, alvo);
  // trocar uma data para trás
  await p.locator(".isr-grade-data").last().click();
  await p.waitForTimeout(500);
  T("a data se abre para trocar", await p.locator(".isr-grade-nova-data").count() === 1, "");
  await p.locator(".isr-grade-nova-data").fill("2026-12-01");
  await p.waitForTimeout(800);
  T("e aceita data que já passou", (await p.evaluate(() => document.body.innerText)).includes("01/12"), "");
  await ctx.close();

  console.log("\n— aceitar substituição —");
  ({ ctx, p } = await abrir("ISR - Painel v3.dc.html",
    { nome: "Adrielly", perfil: "professora", papeis: ["professora"] }));
  const pedido = await p.evaluate(() => {
    const C = window.ISRCRM;
    const t = C.turmasLista().filter((x) => x.teacher === "Carla")[0];
    return C.pedirSubstituicao({ turma: t.nivel + " · " + t.turma, data: "2026-12-22", hora: "13:00",
      motivo: (C.SUBS_MOTIVOS[0] || {}).id || "doenca", por: "Carla" });
  });
  T("a colega pede", pedido.ok, pedido);
  await p.reload();
  await p.waitForTimeout(3000);
  T("o pedido da colega aparece com Aceitar", await p.locator(".isr-sub-colega").count() >= 1, "");
  if (SHOTS) { await p.locator(".isr-sub-colega").first().scrollIntoViewIfNeeded(); await p.screenshot({ path: SHOTS + "/aceitar.png" }); }
  await p.locator(".isr-sub-colega button").first().click();
  await p.waitForTimeout(800);
  const s = await p.evaluate((id) => window.ISRCRM.substituicoesLista().filter((x) => x.id === id)[0], pedido.id);
  T("aceitar atribui a aula a quem aceitou", s && s.status === "atribuida" && s.cobre === "Adrielly", s);
  T("o herói não tem Começar aula", !/Começar aula/.test(await p.evaluate(() => document.body.innerText)), "");
  if (SHOTS) { await p.evaluate(() => window.scrollTo(0, 0)); await p.screenshot({ path: SHOTS + "/painel.png" }); }
  await ctx.close();

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 3));
  await b.close();
  fim();
})();

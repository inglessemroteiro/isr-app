// O CRM em quadro: uma coluna por etapa, e o card muda de etapa
// arrastando — com o mouse, ou segurando com o dedo no celular.
//
// O que esta suíte guarda:
//   — as sete colunas, na ordem do caminho do lead, com a contagem;
//   — arrastar para "Em conversa" muda a etapa e o aviso oferece
//     Desfazer, que devolve o lead para onde estava;
//   — soltar em "Perdido" não perde ninguém sozinho: abre o painel
//     pedindo o motivo, e só o motivo escolhido muda a etapa;
//   — soltar em "Matriculada" pede confirmação e leva à matrícula,
//     sem marcar matriculada quem ainda não pagou;
//   — soltar em "Conversa marcada" pede dia e hora;
//   — no celular, segurar e arrastar também move o card;
//   — o painel do lead mostra a cadência de follow-up, e "Marcar como
//     feito" avança um passo;
//   — o novo lead entra em "Novo";
//   — no celular, nada passa da largura da tela.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const ctx = await P.novoContexto(b, {
    contexto: { viewport: { width: 1440, height: 900 } },
    gestao: { nome: "Carla", perfil: "comercial", papeis: ["comercial"] }
  });
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 220)));
  await p.goto(P.endereco("ISR - CRM v3.dc.html"));
  await p.waitForTimeout(3000);

  console.log("— as colunas —");
  const cols = await p.evaluate(() => [...document.querySelectorAll(".cq-col")].map(c => c.getAttribute("data-etapa")));
  T("as sete etapas, na ordem do caminho do lead",
    cols.join(",") === "a_contatar,em_conversa,reuniao,contrato,incompleta,matriculado,perdido", cols);

  // arrasta com o mouse o card do lead até a coluna da etapa
  const arrastar = async (id, etapa) => {
    const c = await (await p.$(`.cq-card[data-lead="${id}"]`)).boundingBox();
    const a = await (await p.$(`.cq-col[data-etapa="${etapa}"]`)).boundingBox();
    await p.mouse.move(c.x + 40, c.y + 20); await p.mouse.down();
    await p.mouse.move(c.x + 60, c.y + 40, { steps: 4 });
    await p.mouse.move(a.x + a.width / 2, a.y + 120, { steps: 12 });
    await p.mouse.up();
    await p.waitForTimeout(350);
  };
  const estagio = (id) => p.evaluate((i) => window.ISRCRM.getLead(i).estagio, id);
  const lead = await p.evaluate(() => document.querySelector('.cq-col[data-etapa="a_contatar"] .cq-card').getAttribute("data-lead"));
  T("há um lead em Novo para arrastar", !!lead, lead);

  console.log("\n— arrastar muda a etapa, com Desfazer —");
  await arrastar(lead, "em_conversa");
  T("o lead foi para Em conversa", (await estagio(lead)) === "em_conversa");
  T("o card aparece na coluna nova",
    await p.evaluate((i) => !!document.querySelector(`.cq-col[data-etapa="em_conversa"] .cq-card[data-lead="${i}"]`), lead));
  const aviso = await p.evaluate(() => (document.querySelector(".cq-aviso") || {}).innerText || "");
  T("o aviso diz para onde foi e oferece Desfazer", /→ Em conversa/.test(aviso) && /Desfazer/.test(aviso), aviso);
  T("arrastar não abre o painel", await p.evaluate(() => !document.querySelector("aside[role=dialog]")));
  await p.click(".cq-aviso button");
  await p.waitForTimeout(300);
  T("Desfazer devolve para Novo", (await estagio(lead)) === "a_contatar");

  console.log("\n— soltar em Perdido pede o motivo —");
  await arrastar(lead, "perdido");
  let painel = await p.evaluate(() => { const d = document.querySelector("aside[role=dialog]"); return d ? d.innerText : ""; });
  T("o painel abre pedindo o motivo", /Motivo da perda/i.test(painel), painel.slice(0, 160));
  T("e o lead ainda não está perdido", (await estagio(lead)) === "a_contatar");
  await p.evaluate(() => [...document.querySelectorAll("aside[role=dialog] button")].filter(x => x.textContent.trim() === "Preço")[0].click());
  await p.waitForTimeout(300);
  const perdido = await p.evaluate((i) => window.ISRCRM.getLead(i), lead);
  T("o motivo escolhido marca como perdido", perdido.estagio === "perdido" && perdido.motivoPerda === "Preço", perdido.motivoPerda);

  console.log("\n— soltar em Matriculada pede confirmação —");
  const outro = await p.evaluate(() => { const c = document.querySelector('.cq-col[data-etapa="em_conversa"] .cq-card'); return c && c.getAttribute("data-lead"); });
  await arrastar(outro, "matriculado");
  painel = await p.evaluate(() => { const d = document.querySelector("aside[role=dialog]"); return d ? d.innerText : ""; });
  T("o painel pergunta se quer matricular", /Matricular .*\?/.test(painel), painel.slice(0, 160));
  T("o link leva à tela de matrícula do lead",
    await p.evaluate((i) => [...document.querySelectorAll("aside[role=dialog] a")].some(a => a.textContent.trim() === "Abrir matrícula" && a.getAttribute("href").indexOf("id=" + i) > 0), outro));
  T("e ninguém vira matriculada sem a matrícula", (await estagio(outro)) === "em_conversa");
  await p.keyboard.press("Escape");
  await p.waitForTimeout(200);
  T("Esc fecha o painel", await p.evaluate(() => !document.querySelector("aside[role=dialog]")));

  console.log("\n— soltar em Conversa marcada pede dia e hora —");
  await arrastar(outro, "reuniao");
  painel = await p.evaluate(() => { const d = document.querySelector("aside[role=dialog]"); return d ? d.innerText : ""; });
  T("o painel abre na conversa de matrícula", /Conversa de matrícula/i.test(painel) && /hora/i.test(painel), painel.slice(0, 160));
  T("e a etapa só muda quando a conversa for marcada", (await estagio(outro)) === "em_conversa");
  await p.keyboard.press("Escape");

  console.log("\n— o painel mostra a cadência e avança —");
  const novo = await p.evaluate(() => { const c = document.querySelector('.cq-col[data-etapa="a_contatar"] .cq-card'); return c && c.getAttribute("data-lead"); });
  T("ainda há lead em Novo", !!novo);
  await p.click(`.cq-card[data-lead="${novo}"]`);
  await p.waitForTimeout(300);
  painel = await p.evaluate(() => document.querySelector("aside[role=dialog]").innerText);
  T("o painel mostra o passo da cadência", /cadência de follow-up/i.test(painel) && /\d de 4/.test(painel), painel.slice(0, 200));
  const antes = await p.evaluate((i) => window.ISRCRM.cadenciaLeadDe(window.ISRCRM.getPessoa(i)).feitos, novo);
  await p.evaluate(() => [...document.querySelectorAll("aside[role=dialog] button")].filter(x => x.textContent.trim() === "Marcar como feito")[0].click());
  await p.waitForTimeout(300);
  const depois = await p.evaluate((i) => window.ISRCRM.cadenciaLeadDe(window.ISRCRM.getPessoa(i)).feitos, novo);
  T("Marcar como feito avança um passo", depois === antes + 1, { antes, depois });
  T("e o aviso diz quando é o próximo", /Passo \d de 4 feito · próximo em \d\d\/\d\d/.test(await p.evaluate(() => (document.querySelector(".cq-aviso") || {}).innerText || "")));
  await p.keyboard.press("Escape");

  console.log("\n— novo lead entra em Novo —");
  await p.click("text=+ Novo lead");
  await p.fill("aside[role=dialog] input[aria-label=Nome]", "Teste Quadro");
  await p.fill("aside[role=dialog] input[aria-label=WhatsApp]", "+55 11 90000-0000");
  await p.evaluate(() => [...document.querySelectorAll("aside[role=dialog] button")].filter(x => x.textContent.trim() === "Criar lead")[0].click());
  await p.waitForTimeout(400);
  T("o lead novo aparece na coluna Novo",
    await p.evaluate(() => document.querySelector('.cq-col[data-etapa="a_contatar"]').innerText.indexOf("Teste Quadro") >= 0));
  T("nenhum erro de página", erros.length === 0, erros);
  await ctx.close();

  console.log("\n— no celular: segurar e arrastar —");
  const ctx2 = await P.novoContexto(b, {
    contexto: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
    gestao: { nome: "Carla", perfil: "comercial", papeis: ["comercial"] }
  });
  const m = await ctx2.newPage();
  const erros2 = []; m.on("pageerror", (e) => erros2.push(String(e).slice(0, 220)));
  await m.goto(P.endereco("ISR - CRM v3.dc.html"));
  await m.waitForTimeout(3000);
  T("nada passa da largura da tela", await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  const cdp = await ctx2.newCDPSession(m);
  const toque = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const id = await m.evaluate(() => document.querySelector('.cq-col[data-etapa="a_contatar"] .cq-card').getAttribute("data-lead"));
  await m.evaluate((i) => document.querySelector(`.cq-card[data-lead="${i}"]`).scrollIntoView({ block: "center" }), id);
  const r = await (await m.$(`.cq-card[data-lead="${id}"]`)).boundingBox();
  const x = r.x + 60, y = r.y + 30;
  await toque("touchStart", x, y);
  await m.waitForTimeout(450);
  // leva até a borda direita: o quadro anda para a coluna seguinte
  for (let i = 1; i <= 10; i++) { await toque("touchMove", x + (372 - x) * i / 10, y); await m.waitForTimeout(20); }
  await m.waitForTimeout(250);
  await toque("touchMove", 200, y);
  await m.waitForTimeout(120);
  await toque("touchEnd");
  await m.waitForTimeout(400);
  const est = await m.evaluate((i) => window.ISRCRM.getLead(i).estagio, id);
  T("segurar e arrastar move o card para a coluna seguinte", est !== "a_contatar", est);
  T("nenhum erro de página no celular", erros2.length === 0, erros2);
  await ctx2.close();
  await b.close();
  fim();
})();

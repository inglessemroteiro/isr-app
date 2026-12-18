// A porta da turma (Modelo B) e o painel do professor na largura toda.
//
// Dez/2026: o protótipo "Modelo B · Uma porta por turma" substituiu o
// painel e a página da turma. A turma abre em Aula de hoje, com as
// abas Alunas, Plano das aulas e Chamadas; o plano é uma lista de
// sessões, e cada sessão abre como página com o caminho de volta. A
// professora não mexe na matrícula: pede inclusão ou saída à escola.
// A chamada não mexe na folha: a aula marcada conta sozinha, e só a
// exceção (cancelada, remarcada, outra professora) se anota na aula.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const erros = [];
  const AGORA = new Date("2026-12-18T15:00:00Z"); // sexta, 12h em São Paulo
  const PROF = { nome: "Gabi", perfil: "professora", papeis: ["professora"] };

  const abrir = async (tela, largura, busca) => {
    const ctx = await P.novoContexto(b, { gestao: PROF,
      contexto: { viewport: { width: largura || 1440, height: 900 }, timezoneId: "America/Sao_Paulo" } });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => erros.push(tela + ": " + String(e).slice(0, 220)));
    await p.clock.setFixedTime(AGORA);
    await p.goto(P.endereco(tela) + (busca || ""));
    await p.waitForTimeout(3000);
    return { ctx, p };
  };
  const sobra = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const texto = (p) => p.evaluate(() => (document.querySelector("main") || document.body).innerText.replace(/\s+/g, " "));

  console.log("— o painel ocupa a tela —");
  let { ctx, p } = await abrir("ISR - Painel v3.dc.html");
  const larg = await p.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
  T("o conteúdo do painel passa de 1000px no computador", larg >= 1000, larg);
  const tp = await texto(p);
  T("agenda de hoje e a fazer lado a lado", /Agenda de hoje/.test(tp) && /A fazer/.test(tp), tp.slice(0, 400));
  T("sem rolagem para o lado", (await sobra(p)) <= 0, await sobra(p));
  const turma = await p.evaluate(() => {
    const C = window.ISRCRM;
    const hoje = new Date().toISOString().slice(0, 10);
    const t = C.turmasLista().filter((x) => {
      const L = x.nivel + " · " + x.turma;
      const m = C.datasDasSessoes(x.id) || {};
      return C.alunasDaTurma(L).length > 0 && Object.keys(m).some((n) => m[n] && m[n].data === hoje);
    })[0];
    return t ? { id: t.id, L: t.nivel + " · " + t.turma, hoje } : null;
  });
  T("há uma turma com aula hoje", !!turma, turma);
  await ctx.close();
  if (!turma) { await b.close(); return fim(); }

  console.log("\n— a porta abre em Aula de hoje —");
  ({ ctx, p } = await abrir("ISR - Turma v3.dc.html", 1440, "?id=" + turma.id));
  const abas = await p.evaluate(() => [...document.querySelectorAll("main button, main a")]
    .map((x) => x.textContent.trim())
    .filter((t) => /^(Aula de hoje|Alunas|Plano das aulas|Chamadas)$/.test(t)));
  T("as quatro abas da porta, nesta ordem",
    abas.slice(0, 4).join(" · ") === "Aula de hoje · Alunas · Plano das aulas · Chamadas", abas);
  let t = await texto(p);
  T("a sessão do dia com plano e lição", /Session \d+/.test(t) && /Plano da aula/.test(t) && /Lição de casa/.test(t), t.slice(0, 400));
  T("a porta não tem mais o registro da aula", !/Registro da aula|FEITO|ponto/i.test(t), "");
  T("e tem o discreto Cancelar, remarcar ou substituir", /Cancelar, remarcar ou substituir/.test(t), "");
  T("e a chamada de hoje também", /Chamada · hoje/.test(t), "");
  await p.getByText("todas presentes", { exact: true }).click();
  await p.waitForTimeout(400);
  await p.getByText("Salvar chamada", { exact: true }).click();
  await p.waitForTimeout(800);
  const salva = await p.evaluate((u) => {
    const ch = window.ISRCRM.getChamada(u.L, u.hoje);
    return ch ? Object.values(ch.presencas || {}).map(window.ISRCRM.estadoPresenca) : [];
  }, turma);
  T("todas presentes + salvar grava a chamada do dia",
    salva.length > 0 && salva.every((x) => x === "presente"), salva);
  // A chamada não está ligada à folha (pedido da Gabi, dez/2026):
  // salvar a chamada não anota nada na aula.
  const anotada = await p.evaluate((u) => window.ISRCRM.getPonto(u.L, u.hoje), turma);
  T("salvar a chamada não anota nada na aula", !anotada || !anotada.status, anotada);

  console.log("\n— o plano é uma lista; a sessão abre como página —");
  await p.getByText("Plano das aulas", { exact: true }).first().click();
  await p.waitForTimeout(800);
  const linhas = await p.locator(".isr-plano-linha").count();
  T("uma linha por sessão", linhas >= 3, linhas);
  await p.locator(".isr-plano-abrir").first().click();
  await p.waitForTimeout(800);
  t = await texto(p);
  T("o Plano abre a sessão como página", /← Plano das aulas/.test(t) && (await p.locator(".isr-plano-linha").count()) === 0, t.slice(0, 300));
  await p.getByText("← Plano das aulas", { exact: true }).click();
  await p.waitForTimeout(600);
  T("e volta para a lista", (await p.locator(".isr-plano-linha").count()) === linhas, "");

  console.log("\n— chamadas: a data abre o editor —");
  await p.getByText("Chamadas", { exact: true }).first().click();
  await p.waitForTimeout(800);
  await p.locator(".isr-grade-data").first().click();
  await p.waitForTimeout(500);
  T("a data clicada abre o editor com a data", (await p.locator(".isr-grade-nova-data").count()) === 1, "");

  console.log("\n— alunas: a professora pede, não matricula —");
  await p.getByText("Alunas", { exact: true }).first().click();
  await p.waitForTimeout(800);
  t = await texto(p);
  T("a frequência de cada aluna aparece", /presença \d+%/.test(t), t.slice(0, 300));
  await p.locator("input[placeholder='Nome da aluna']").fill("Aluna Exemplo");
  await p.getByText("Pedir inclusão", { exact: true }).click();
  await p.waitForTimeout(600);
  const pedido = await p.evaluate(() => window.ISRCRM.tarefasLista()
    .filter((x) => /^Incluir aluna na turma · Aluna Exemplo/.test(x.titulo)).map((x) => x.dono));
  T("o pedido de inclusão vira tarefa da coordenação", pedido.length === 1, pedido);
  await ctx.close();

  console.log("\n— no celular, uma coluna —");
  ({ ctx, p } = await abrir("ISR - Turma v3.dc.html", 390, "?id=" + turma.id));
  T("a porta não rola para o lado em 390px", (await sobra(p)) <= 0, await sobra(p));
  await ctx.close();
  ({ ctx, p } = await abrir("ISR - Painel v3.dc.html", 390));
  T("o painel não rola para o lado em 390px", (await sobra(p)) <= 0, await sobra(p));
  await ctx.close();

  T("nenhum erro de script", erros.length === 0, erros);
  await b.close();
  fim();
})();

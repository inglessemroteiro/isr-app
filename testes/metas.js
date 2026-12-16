// A tela Campanha de matrícula: o número, o ritmo de cada semana e de onde a meta sai.
//
// A página antiga tinha três números soltos ("27 de 8 · 338%") e nenhum
// ritmo, e a equipe não sabia dizer se a campanha estava atrás ou à
// frente. O que esta suíte guarda:
//
//   — a base da meta faz a conta que a escola combinou:
//       renovações esperadas = alunas do ciclo anterior × % de renovação
//       matrículas novas     = alunas no fim do ciclo − renovações esperadas
//       leads                = matrículas novas ÷ conversão
//     e grava as metas de sempre (matrículas, leads) para as outras telas;
//   — a base recusa o que não fecha (fim da campanha antes do início,
//     conversão zero);
//   — as semanas começam no dia do início da campanha, e cada lead,
//     matrícula e renovação cai na semana da data dele;
//   — a tabela mostra no máximo 4 semanas, com setas, filtro e período
//     maior pelo menu, e a semana se escreve "Semana 4 · 22 – 28 nov";
//   — cada número abre a lista de quem está por trás dele.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const ctx = await P.novoContexto(b, {
    contexto: { viewport: { width: 1300, height: 1000 } },
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"], email: "gestora@exemplo.teste" }
  });
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 220)));
  await p.goto(P.endereco("ISR - Campanha v3.dc.html"));
  await p.waitForTimeout(2500);

  console.log("— a conta da base —");
  const conta = await p.evaluate(() => {
    const C = window.ISRCRM;
    const ruim1 = C.salvarBaseDaMeta({ inicio: "2026-11-01", fim: "2026-10-01", alunasFim: 31, alunasBase: 31, renovacaoPct: 80, conversao: 29 });
    const ruim2 = C.salvarBaseDaMeta({ inicio: "2026-11-01", fim: "2027-01-31", alunasFim: 31, alunasBase: 31, renovacaoPct: 80, conversao: 0 });
    const ok = C.salvarBaseDaMeta({ inicio: "2026-11-02", fim: "2027-01-31", alunasFim: 31, alunasBase: 31, renovacaoPct: 80, conversao: 29 });
    const M = C.metasAtuais(), d = C.metaDaCampanha();
    return { ruim1: ruim1.ok, ruim2: ruim2.ok, ok: ok.ok, meta: d.meta, base: d.base,
      gravadas: [M.matriculas, M.leads], nSem: d.nSemanas, s1: d.semanas[0], ult: d.semanas[d.semanas.length - 1] };
  });
  T("fim da campanha antes do início é recusado", conta.ruim1 === false, conta);
  T("conversão zero é recusada", conta.ruim2 === false, conta);
  T("31 × 80% = 25 renovações esperadas", conta.base.renovacoesEsperadas === 25 && conta.meta.renovacoes === 25, conta.meta);
  T("31 − 25 = 6 matrículas novas", conta.meta.matriculas === 6, conta.meta);
  T("6 ÷ 29% = 21 leads", conta.meta.leads === 21, conta.meta);
  T("as metas de sempre ficam gravadas para as outras telas", conta.gravadas[0] === 6 && conta.gravadas[1] === 21, conta.gravadas);
  T("a semana 1 começa no dia do início da campanha",
    conta.s1.inicio === "2026-11-02" && conta.s1.fim === "2026-11-08", conta.s1);
  T("a última semana termina no fim da campanha", conta.ult.fim === "2027-01-31" && conta.nSem === 13, conta.ult);

  console.log("\n— cada lead cai na semana da data dele —");
  const semana = await p.evaluate(() => {
    const C = window.ISRCRM, d = C.metaDaCampanha();
    const porSemana = d.semanas.reduce((a, s) => a + s.leads, 0);
    const l = d.listas.leads[0];
    const s = l ? d.semanas.find(w => l.data >= w.inicio && l.data <= w.fim) : null;
    return { porSemana, total: d.feito.leads, temSemana: !l || !!(s && s.leads > 0) };
  });
  T("a soma das semanas é o total de leads", semana.porSemana === semana.total, semana);
  T("o lead mais novo está na semana dele", semana.temSemana, semana);

  await p.reload(); await p.waitForTimeout(2000);
  const tela = await p.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
  console.log("\n— a tela —");
  T("a base mostra a conta", /Renovação esperada\s*80%\s*· 25 alunas/.test(tela) && /Matrículas novas\s*calculado\s*6/.test(tela), tela.slice(-700));
  T("a campanha aparece com as semanas", /2 nov – 31 jan\s*· 13 semanas/.test(tela), tela.slice(-700));
  const linhas = () => p.$$eval(".mt-tabela tbody tr td:first-child", t => t.map(x => x.innerText.replace(/\s+/g, " ").trim()));
  const l1 = await linhas();
  T("no máximo 4 semanas na tela", l1.length === 4, l1);
  T("a semana se escreve com número e datas", /^Semana \d+ (hoje )?\d+ – \d+ \w+|^Semana \d+ (hoje )?\d+ \w+ – \d+ \w+/.test(l1[0]), l1);
  T("a semana de hoje está marcada", l1.some(x => /hoje/.test(x)), l1);
  await p.click("[aria-label='Semanas anteriores']");
  const l2 = await linhas();
  T("a seta volta uma semana", l2[1] && l2[1].split(" ")[1] === l1[0].split(" ")[1], [l1, l2]);
  await p.selectOption(".mt-select", "tudo");
  T("o menu mostra a campanha inteira", (await linhas()).length === 13);
  await p.selectOption(".mt-select", "4");
  await p.click(".mt-ferramentas button:has-text('Matrículas')");
  const cols = await p.$$eval(".mt-tabela th", t => t.map(x => x.textContent.trim()));
  T("o filtro troca as colunas", cols.join(",") === "Semana,Na semana,Acumulado,Esperado,", cols);
  await p.click(".mt-ferramentas button:has-text('Todas')");
  const cols2 = await p.$$eval(".mt-tabela th", t => t.map(x => x.textContent.trim()));
  T("em Todas, só o número de cada semana", cols2.join(",") === "Semana,Leads,Matrículas,Renovações", cols2);

  await p.click(".mt-kpi >> nth=1"); await p.waitForTimeout(200);
  const gav = await p.evaluate(() => ({ t: (document.querySelector(".mt-gaveta h2") || {}).textContent,
    n: document.querySelectorAll(".mt-gaveta .mt-linha").length, total: window.ISRCRM.metaDaCampanha().feito.leads }));
  T("o número de leads abre a lista de leads", gav.t === "Leads" && gav.n === gav.total, gav);
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  T("Esc fecha a lista", !(await p.$(".mt-gaveta")));

  console.log("\n— o que veio da tela Matrículas do ciclo —");
  // as matrículas do exemplo são de julho em diante
  await p.evaluate(() => window.ISRCRM.salvarBaseDaMeta({ inicio: "2026-07-01", fim: "2027-01-31",
    alunasFim: 31, alunasBase: 31, renovacaoPct: 80, conversao: 29 }));
  await p.reload(); await p.waitForTimeout(2000);
  const mats =await p.evaluate(() => window.ISRCRM.metaDaCampanha().feito.matriculas);
  if (mats) {
    await p.click(".mt-kpi >> nth=0"); await p.waitForTimeout(200);
    const det = await p.evaluate(() => ({ t: (document.querySelector(".mt-gaveta") || {}).innerText || "",
      datas: document.querySelectorAll(".mt-gaveta input[type=date]").length }));
    T("a lista de matrículas mostra pacote e mensalidade", /Pacote .*mensalidade/.test(det.t), det.t.slice(0, 300));
    T("e o início das aulas, que se pode mudar ali", det.datas === mats, det);
    await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  } else T("há matrícula na campanha de exemplo para conferir a lista", false);
  const cal = await p.evaluate(() => (document.querySelector("main").innerText || "").replace(/\s+/g, " "));
  T("o calendário do ciclo está na tela", /Calendário do ciclo/.test(cal) && /Turmas online/.test(cal) && /Turma presencial/.test(cal), cal.slice(-600));
  await p.click("button:has-text('Alterar datas'), button:has-text('Informar datas') >> nth=0");
  const gravou = await p.evaluate(() => {
    const ls = [...document.querySelectorAll("main label")].filter(l => /Primeira aula|Última aula/.test(l.textContent));
    return ls.length;
  });
  T("o calendário abre o formulário com primeira e última aula", gravou === 2, gravou);
  await p.locator("main label:has-text('Última aula') input").fill("2027-03-31");
  await p.locator("main label:has-text('Primeira aula') input").fill("2027-01-05");
  await p.locator("main label:has-text('Ciclo') input").first().fill("1.2027");
  await p.click("main button:has-text('Salvar') >> nth=-1"); await p.waitForTimeout(300);
  const jan = await p.evaluate(() => window.ISRCRM.cicloJanela("online"));
  T("salvar grava o ciclo que a agenda usa", jan.label === "1.2027" && jan.inicio === "2027-01-05" && jan.fim === "2027-03-31", jan);

  await p.click("text=Editar");
  await p.locator(".mt-form input[type=number]").nth(0).fill("34");
  T("a prévia refaz a conta enquanto digita", /9 matrículas novas · 32 leads · \d+ semanas/.test(await p.textContent(".mt-form + div")));
  await p.click("text=Cancelar");

  await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(400);
  T("no celular nada passa da largura da tela", (await p.evaluate(() => document.documentElement.scrollWidth)) <= 390);
  T("sem erros na página", erros.length === 0, erros);
  await b.close();
  fim();
})();

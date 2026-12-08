// A turma muda de presencial para online na própria tela dela.
//
// O QUE ESTA SUÍTE GUARDA
//
// A modalidade só se editava na LISTA de turmas, e não na tela da
// turma — que é onde a escola olha quando a turma muda. Sem o campo, a
// saída foi escrever "(presencial)" dentro do nome. E aí o título
// ficava "Seg 09h NL (presencial) · Seg 09h NL · B1 · Speaking Group":
// o nome duas vezes, porque o cadastro antigo traz o horário dentro do
// campo de nível.
//
// Guarda três coisas:
//   — a modalidade se edita na tela da turma, e fica gravada;
//   — o título não repete o que já está nele;
//   — e a tela em inglês não mistura português.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const ctx = await P.novoContexto(b, {
    contexto: { viewport: { width: 1400, height: 1200 } },
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] }
  });
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 220)));

  // a página tem de abrir antes: o crm-data só existe dentro dela
  await p.goto(P.endereco("ISR - Turma v3.dc.html"));
  await p.waitForTimeout(3000);
  const cen = await p.evaluate(() => {
    const C = window.ISRCRM;
    const u = (C.ocupacaoTurmas() || [])[0];
    const raw = C.turmasLista().filter((x) => x.id === u.id)[0] || {};
    return { id: u.id, nivel: raw.nivel, turma: raw.turma };
  });
  await p.goto(P.endereco("ISR - Turma v3.dc.html") + "?id=" + cen.id);
  await p.waitForTimeout(3000);

  console.log("— a modalidade se edita aqui —");
  const abriu = await p.evaluate(() => {
    const bt = [...document.querySelectorAll("button")]
      .filter((x) => /Editar turma|Edit class/.test((x.textContent || "").trim()))[0];
    if (bt) bt.click();
    return !!bt;
  });
  await p.waitForTimeout(1200);
  const campo = await p.evaluate(() => {
    const sel = [...document.querySelectorAll("select")]
      .filter((s) => [...s.options].some((o) => /Presencial|In person/.test(o.textContent)))[0];
    if (!sel) return { tem: false };
    return { tem: true,
      opcoes: [...sel.options].map((o) => o.value),
      atual: sel.value };
  });
  T("o botão de editar a turma existe", abriu, { abriu });
  T("e a edição tem o campo de modalidade", campo.tem, campo);
  T("com as duas opções",
    campo.tem && campo.opcoes.indexOf("online") >= 0
    && campo.opcoes.indexOf("presencial") >= 0, campo);

  const mudou = await p.evaluate(() => {
    const sel = [...document.querySelectorAll("select")]
      .filter((s) => [...s.options].some((o) => /Presencial|In person/.test(o.textContent)))[0];
    if (!sel) return { ok: false };
    sel.value = "presencial";
    const bt = [...document.querySelectorAll("button")]
      .filter((x) => /^Salvar$|^Save$/.test((x.textContent || "").trim()))[0];
    if (bt) bt.click();
    return { ok: !!bt };
  });
  await p.waitForTimeout(1200);
  const gravou = await p.evaluate((c) =>
    (window.ISRCRM.turmasLista().filter((x) => x.id === c.id)[0] || {}).modalidade, cen);
  T("o botão de salvar estava na tela", mudou.ok, mudou);
  T("presencial fica gravado", gravou === "presencial", { gravou });

  // e volta para online, que é o caso da escola
  await p.evaluate(() => {
    const bt = [...document.querySelectorAll("button")]
      .filter((x) => /Editar turma|Edit class/.test((x.textContent || "").trim()))[0];
    if (bt) bt.click();
  });
  await p.waitForTimeout(1000);
  await p.evaluate(() => {
    const sel = [...document.querySelectorAll("select")]
      .filter((s) => [...s.options].some((o) => /Presencial|In person/.test(o.textContent)))[0];
    if (sel) sel.value = "online";
    const bt = [...document.querySelectorAll("button")]
      .filter((x) => /^Salvar$|^Save$/.test((x.textContent || "").trim()))[0];
    if (bt) bt.click();
  });
  await p.waitForTimeout(1200);
  const voltou = await p.evaluate((c) =>
    (window.ISRCRM.turmasLista().filter((x) => x.id === c.id)[0] || {}).modalidade, cen);
  T("e online também", voltou === "online", { voltou });

  console.log("\n— o título não repete o que já está nele —");
  // o cadastro antigo traz o horário dentro do campo de nível
  const repetido = await p.evaluate((c) => {
    window.ISRCRM.updateTurma(c.id, {
      nivel: "Seg 09h NL · B1 · Speaking Group", turma: "Seg 09h NL (presencial)" });
    return true;
  }, cen);
  await p.reload();
  await p.waitForTimeout(3000);
  const titulo = await p.evaluate(() => {
    const h = document.querySelector("h1");
    return { texto: h ? h.textContent.trim() : "" };
  });
  T("o cadastro foi preparado", repetido, { repetido });
  T("o título não traz o horário duas vezes",
    (titulo.texto.match(/Seg 09h NL/g) || []).length === 1, titulo);
  T("e continua dizendo qual turma é",
    /Speaking Group/.test(titulo.texto), titulo);

  // o cadastro de verdade da escola, devolvido como estava: o título
  // continua juntando horário e nível, que é o caso comum
  await p.evaluate((c) => {
    window.ISRCRM.updateTurma(c.id, { nivel: c.nivel, turma: c.turma });
  }, cen);
  await p.reload();
  await p.waitForTimeout(3000);
  const normal = await p.evaluate(() => {
    const h = document.querySelector("h1");
    return { texto: h ? h.textContent.trim() : "" };
  });
  T("cadastro sem repetição continua mostrando as duas partes",
    normal.texto.indexOf("·") > 0 && normal.texto.length > 6, normal);

  console.log("\n— a tela em inglês não mistura português —");
  const emIngles = await p.evaluate(() => {
    const bt = [...document.querySelectorAll("*")]
      .filter((x) => x.children.length === 0 && x.textContent.trim() === "EN")[0];
    if (bt) bt.click();
    return !!bt;
  });
  await p.waitForTimeout(1600);
  await p.evaluate(() => {
    const aba = [...document.querySelectorAll("*")]
      .filter((x) => x.children.length === 0 && /^Lesson plans$/.test(x.textContent.trim()))[0];
    if (aba) aba.click();
  });
  await p.waitForTimeout(1600);
  const mistura = await p.evaluate(() => {
    const t = (document.querySelector("main") || document.body).innerText;
    const achados = [];
    [/\bsessão\b/, /\bAjustar\b/, /no roteiro/, /\bpronta\b/, /ainda não revisada/]
      .forEach((re) => { const m = t.match(re); if (m) achados.push(m[0]); });
    return { achados, trecho: t.replace(/\s+/g, " ").slice(0, 400) };
  });
  T("o botão de trocar idioma existe", emIngles, { emIngles });
  T("nenhuma palavra em português sobra no plano em inglês",
    mistura.achados.length === 0, mistura);

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 2));
  await b.close();
  fim();
})();

// A tela de Programas refeita pela pesquisa "Programas, turmas e
// projetos".
//
// O que esta suíte guarda:
//   — o ciclo entra na identidade: o cartão diz "Traditions · 2.2026",
//     e dois programas de mesmo nome em ciclos diferentes deixam de
//     ser cartões iguais;
//   — os quatro estados são derivados e a tela abre no "em uso";
//   — o programa sem sessão sai da vista padrão, vai para Rascunhos e
//     diz o que falta;
//   — nível e ciclo são filtros separados, não pílulas misturadas;
//   — duplicar pergunta o ciclo, mantém o nome e não mexe no original;
//   — no celular nada passa da largura da tela, e nada é mais pesado
//     que 600.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const erros = [];
  const ctx = await P.novoContexto(b, {
    contexto: { viewport: { width: 1440, height: 1200 } },
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] }
  });
  const p = await ctx.newPage();
  p.on("pageerror", e => erros.push(String(e).slice(0, 220)));
  const texto = () => p.evaluate(() => document.querySelector("main").innerText.replace(/\s+/g, " "));
  const clicar = (re) => p.evaluate((src) => {
    const r = new RegExp(src);
    const bt = [...document.querySelectorAll("main button")].filter(x => r.test(x.textContent.trim()))[0];
    if (bt) bt.click();
    return !!bt;
  }, re.source);

  await p.goto(P.endereco("ISR - Programas v3.dc.html"));
  await p.waitForTimeout(3000);

  console.log("— a tela abre no que está em uso —");
  let t = await texto();
  const pressionado = await p.evaluate(() => {
    const bt = document.querySelector('main nav button[aria-pressed="true"]');
    return bt ? bt.textContent.trim() : "";
  });
  T("a régua dos estados abre em Em uso", /^Em uso · \d+$/.test(pressionado), pressionado);
  T("a caixa azul longa saiu", !/roda em quantos ciclos/.test(t), t.slice(0, 300));
  T("o cartão mostra o ciclo junto do nome", /Traditions · 2\.2026/.test(t), t.slice(0, 600));
  T("e a etiqueta do estado", /em uso/.test(t), t.slice(0, 600));
  T("nível e ciclo são campos de escolha separados",
    await p.evaluate(() => document.querySelectorAll("main .pg-filtros select").length === 2), {});

  console.log("\n— o rascunho vazio sai da vista padrão —");
  const montou = await p.evaluate(() => {
    const C = window.ISRCRM;
    const r = C.salvarProgramaEstudo({ nome: "Rascunho Teste", nivel: "Basics (A1)",
      origem: { nivel: "Basics (A1)", ciclo: "4.2026" } });
    return r.ok;
  });
  await p.reload();
  await p.waitForTimeout(2800);
  t = await texto();
  T("o rascunho não aparece no Em uso", montou && !/Rascunho Teste/.test(t), t.slice(0, 400));
  T("existe a aba Rascunhos", await clicar(/^Rascunhos · \d+$/), {});
  await p.waitForTimeout(700);
  t = await texto();
  T("e nela o rascunho aparece com o ciclo", /Rascunho Teste · 4\.2026/.test(t), t.slice(0, 600));
  T("dizendo o que falta", /Falta escrever as sessões/.test(t), t.slice(0, 600));

  console.log("\n— o filtro de ciclo —");
  await p.evaluate(() => {
    const s = document.querySelectorAll("main .pg-filtros select")[1];
    const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
    set.call(s, "2.2026");
    s.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await p.waitForTimeout(600);
  t = await texto();
  T("filtrar pelo ciclo 2.2026 tira o rascunho do 4.2026", !/Rascunho Teste/.test(t), t.slice(0, 400));
  await p.evaluate(() => {
    const s = document.querySelectorAll("main .pg-filtros select")[1];
    const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
    set.call(s, "");
    s.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await p.waitForTimeout(400);

  console.log("\n— a busca acha em qualquer estado —");
  await p.evaluate(() => {
    const i = document.querySelector("main .pg-busca");
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    set.call(i, "rascunho teste");
    i.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await clicar(/^Em uso · \d+$/);
  await p.evaluate(() => {
    const i = document.querySelector("main .pg-busca");
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    set.call(i, "rascunho teste");
    i.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await p.waitForTimeout(600);
  t = await texto();
  T("buscando o nome, o rascunho aparece mesmo estando em Em uso", /Rascunho Teste/.test(t), t.slice(0, 500));
  await p.evaluate(() => {
    const i = document.querySelector("main .pg-busca");
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    set.call(i, "");
    i.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await p.waitForTimeout(400);

  console.log("\n— duplicar para outro ciclo —");
  const antes = await p.evaluate(() => {
    const C = window.ISRCRM;
    const l = C.programasEstudoLista({ comArquivados: true });
    const pg = l.filter(x => x.nome === "Traditions" && x.sessoes > 0)[0];
    return { n: l.length, id: pg.id, nivel: pg.nivel, sessoes: pg.sessoes,
      ciclo: (C.getProgramaEstudo(pg.id).origem || {}).ciclo };
  });
  T("abre a escolha do ciclo", await clicar(/^Duplicar para outro ciclo$/), {});
  await p.waitForTimeout(500);
  const botaoCriar = await p.evaluate(() => {
    const bt = [...document.querySelectorAll("main button")]
      .filter(x => /^Criar a cópia para /.test(x.textContent.trim()))[0];
    return bt ? bt.textContent.trim() : "";
  });
  T("com um ciclo já escolhido", /^Criar a cópia para \d+\.\d{4}$/.test(botaoCriar), botaoCriar);
  await clicar(/^Criar a cópia para /);
  await p.waitForTimeout(900);
  const depois = await p.evaluate((a) => {
    const C = window.ISRCRM;
    const l = C.programasEstudoLista({ comArquivados: true });
    const novos = l.filter(x => x.nome === "Traditions" && x.id !== a.id
      && x.nivel === a.nivel && (C.getProgramaEstudo(x.id).origem || {}).ciclo !== a.ciclo);
    const nv = novos[0];
    return { n: l.length, temCopia: !!nv,
      cicloCopia: nv ? (C.getProgramaEstudo(nv.id).origem || {}).ciclo : "",
      sessoesCopia: nv ? nv.sessoes : 0,
      cicloOriginal: (C.getProgramaEstudo(a.id).origem || {}).ciclo,
      sessoesOriginal: C.syllabusDoPrograma(a.id).length,
      painelAberto: /nome do programa/.test(document.querySelector("main").innerText) };
  }, antes);
  T("a cópia nasce com o mesmo nome e as mesmas sessões",
    depois.temCopia && depois.sessoesCopia === antes.sessoes, depois);
  T("marcada com o ciclo escolhido", depois.cicloCopia === botaoCriar.replace("Criar a cópia para ", ""), depois);
  T("e o original não muda", depois.cicloOriginal === antes.ciclo
    && depois.sessoesOriginal === antes.sessoes, depois);
  T("a cópia abre para editar", depois.painelAberto, depois);

  console.log("\n— o peso das letras —");
  const pesos = await p.evaluate(() => {
    const maior = [];
    document.querySelectorAll("main *").forEach(el => {
      if (!el.childNodes.length || el.offsetParent === null) return;
      const w = parseInt(getComputedStyle(el).fontWeight, 10);
      if (w > 600 && el.textContent.trim()) maior.push(el.tagName + ":" + el.textContent.trim().slice(0, 30));
    });
    return maior;
  });
  T("nada na tela pesa mais que 600", pesos.length === 0, pesos.slice(0, 5));

  console.log("\n— no celular —");
  const ctx2 = await P.novoContexto(b, {
    contexto: { viewport: { width: 390, height: 844 } },
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] }
  });
  const p2 = await ctx2.newPage();
  p2.on("pageerror", e => erros.push(String(e).slice(0, 220)));
  await p2.goto(P.endereco("ISR - Programas v3.dc.html"));
  await p2.waitForTimeout(3000);
  const larg = await p2.evaluate(() => ({ sw: document.documentElement.scrollWidth,
    w: window.innerWidth,
    colunas: getComputedStyle(document.querySelector("main .pg-grade")).gridTemplateColumns.split(" ").length }));
  T("nada passa da largura da tela", larg.sw <= larg.w, larg);
  T("os cartões ficam numa coluna só", larg.colunas === 1, larg);
  await ctx2.close();

  T("nenhum erro de página", erros.length === 0, erros);
  await ctx.close();
  await b.close();
  fim();
})();

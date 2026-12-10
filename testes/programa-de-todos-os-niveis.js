// Um programa pode servir a todos os níveis.
//
// O QUE A ESCOLA DISSE
//
// No ciclo que começa em outubro de 2026, as dez sessões são as mesmas
// do First Steps ao Advanced: o mesmo título e o mesmo conteúdo. Até
// aqui o sistema exigia um nível para cada programa, porque partia do
// princípio contrário — o de que cada nível ensina coisa diferente na
// mesma semana.
//
// Com o nível obrigatório, a escola teria de escolher um por acaso, e
// aí o programa sumia da escolha das turmas de todos os outros níveis.
// Ou teria de escrever as mesmas dez sessões sete vezes.
//
// O QUE ESTA SUÍTE GUARDA
//
//   — programa sem nível é aceito, e quer dizer "serve a qualquer
//     turma";
//   — as sessões dele também, porque dentro de um programa quem
//     identifica a sessão é o programa;
//   — sessão SOLTA, sem programa, continua exigindo o nível: sem
//     programa é por nível e ciclo que a turma acha o syllabus dela;
//   — uma turma de qualquer nível pode apontar para ele, e as sessões
//     aparecem no plano dela.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const ctx = await P.novoContexto(b, {
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] }
  });
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(P.endereco("ISR - Painel v3.dc.html"));
  await p.waitForTimeout(2800);

  console.log("— o programa sem nível —");
  const feito = await p.evaluate(() => {
    const C = window.ISRCRM;
    const semNivel = C.salvarProgramaEstudo({ nome: "Ciclo 26.2 Teste" });
    const comNome = C.salvarProgramaEstudo({ nome: "" });
    return {
      criou: !!(semNivel && semNivel.ok),
      erroDoSemNivel: (semNivel && semNivel.erro) || "",
      id: semNivel && semNivel.programa ? semNivel.programa.id : "",
      nivelGravado: semNivel && semNivel.programa ? (semNivel.programa.nivel || "") : "?",
      semNome: !!(comNome && comNome.ok),
      erroSemNome: (comNome && comNome.erro) || ""
    };
  });
  T("programa sem nível é aceito", feito.criou === true, feito.erroDoSemNivel);
  T("e fica mesmo sem nível", feito.nivelGravado === "", feito.nivelGravado);
  T("o nome continua obrigatório",
    feito.semNome === false && /nome/i.test(feito.erroSemNome), feito.erroSemNome);

  console.log("\n— as sessões dele —");
  const sess = await p.evaluate((pgId) => {
    const C = window.ISRCRM;
    const titulos = ["Our End of Year Dishes", "Meet My Family",
      "The Story Behind the Dish"];
    const res = titulos.map((t, i) => C.salvarSessaoSyllabus({
      programaId: pgId, n: i + 1, titulo: t, projeto: "Ciclo 26.2 Teste" }));
    const solta = C.salvarSessaoSyllabus({ n: 1, titulo: "Sessão solta" });
    return {
      todasOk: res.every((r) => r && r.ok),
      erro: (res.filter((r) => r && !r.ok)[0] || {}).erro || "",
      quantas: (C.syllabusDoPrograma(pgId) || []).length,
      titulos: (C.syllabusDoPrograma(pgId) || []).map((s) => s.titulo),
      soltaOk: !!(solta && solta.ok), erroDaSolta: (solta && solta.erro) || ""
    };
  }, feito.id);
  T("as sessões do programa sem nível são aceitas", sess.todasOk === true, sess.erro);
  T("e ficam guardadas no programa", sess.quantas === 3, sess);
  T("com os títulos escritos",
    sess.titulos.indexOf("Our End of Year Dishes") >= 0, sess.titulos);
  T("sessão solta, sem programa, continua exigindo o nível",
    sess.soltaOk === false && /n(í|i)vel/i.test(sess.erroDaSolta), sess.erroDaSolta);

  console.log("\n— a turma aponta para ele —");
  const naTurma = await p.evaluate((pgId) => {
    const C = window.ISRCRM;
    // uma turma de qualquer nível: o programa não é do nível dela
    const t = (C.turmasLista() || [])[0];
    const r = C.definirProgramaDaTurma(t.id, pgId);
    const pg = C.programaDaTurma(C.turmasLista().filter((x) => x.id === t.id)[0]);
    return { ok: !!(r && r.ok), erro: (r && r.erro) || "",
      nivelDaTurma: t.nivel, programa: pg ? pg.nome : "",
      sessoes: (C.syllabusDaTurma(C.turmasLista().filter((x) => x.id === t.id)[0]) || []).length };
  }, feito.id);
  T("uma turma de qualquer nível pode escolher o programa",
    naTurma.ok === true, naTurma.erro);
  T("e ele passa a ser o programa dela",
    naTurma.programa === "Ciclo 26.2 Teste", naTurma);
  T("com as sessões dele no plano da turma", naTurma.sessoes === 3, naTurma);

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 2));
  await b.close();
  fim();
})();

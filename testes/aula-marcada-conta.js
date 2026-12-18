// A aula marcada conta sozinha na folha.
//
// Dez/2026, decisão da Gabi: não existe mais registrar a aula depois de
// dar. Se a aula está na agenda, ela foi dada. A professora ou a
// operação só anotam o que fugiu do normal, quando houve algum erro:
// "Cancelar aula" (sai da conta), "Remarcar para outro dia" (conta na
// data nova) e "Outra professora deu a aula" (conta para quem deu).
// A chamada (presença das alunas) NÃO está ligada a nada disso.
//
// O que esta suíte guarda:
//   — de dezembro de 2026 em diante, a aula da agenda conta sem nenhum
//     toque e sem chamada; antes disso, a régua antiga continua;
//   — registros antigos seguem legíveis ("feito"/"falta" = dada;
//     "cancelada_escola" = cancelada); não se grava mais "feito";
//   — cancelar tira da conta; remarcar move para a data nova; a
//     substituição paga quem deu, e não a titular;
//   — salvar a chamada não muda nada na folha (turma e particular);
//   — a aula particular conta pelo horário da ficha (série marcada ou
//     horário fixo); sem horário, "sem horário no cadastro" e zero;
//   — no Painel e na Turma: o discreto "Cancelar, remarcar ou
//     substituir", com "Cancelada", "Remarcada para dd/mm", "Dada por
//     <nome>" e "Desfazer"; a palavra "ponto" não aparece; 390 px cabe.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const erros = [];
  const AGORA = new Date("2026-12-15T21:00:00Z"); // terça, depois das aulas do dia

  const abrir = async (tela, gestao, largura, busca) => {
    const ctx = await P.novoContexto(b, { gestao,
      contexto: { viewport: { width: largura || 1280, height: 1500 }, deviceScaleFactor: 1,
        timezoneId: "America/Sao_Paulo" } });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => erros.push(tela + ": " + String(e).slice(0, 220)));
    await p.clock.setFixedTime(AGORA);
    await p.goto(P.endereco(tela) + (busca || ""));
    await p.waitForTimeout(3000);
    return { ctx, p };
  };
  const texto = (p) => p.evaluate(() => (document.querySelector("main") || document.body).innerText);
  const sobra = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

  console.log("— a régua da folha —");
  let { ctx, p } = await abrir("ISR - Folha v3.dc.html",
    { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] });
  const r = await p.evaluate(() => {
    const C = window.ISRCRM;
    const u = C.turmasLista().filter((x) => x.teacher === "Carla" && /TUE/.test(x.turma))[0];
    const L = u.nivel + " · " + u.turma;
    const n = () => C.aulasDadasNoMes(L, "2026-12", true).aulas;
    const out = { L };
    out.datas = C.aulasDaTurmaNoMes(L, "2026-12").map((a) => a.data);
    out.antes = n();
    // sem nenhuma chamada da turma no mês, a conta é a mesma
    const chs = JSON.parse(localStorage.getItem("isr_chamadas_v1") || "{}");
    out.datas.forEach((d) => { delete chs[L + "|" + d]; });
    localStorage.setItem("isr_chamadas_v1", JSON.stringify(chs));
    out.semChamada = out.datas.every((d) => !C.getChamada(L, d)) && n() === out.antes;
    out.novembroAntes = C.aulasDadasNoMes(L, "2026-11", true).aulas;
    out.totalCarlaAntes = C.extratoDaFolha("Carla", "2026-12").total;
    // não se grava mais "feito": a aula marcada já é dada
    out.feitoRecusado = C.marcarExcecaoDaAula(L, out.datas[0], "feito", { por: "Carla" });
    // registros antigos seguem legíveis
    const antigo = (st) => {
      const m = JSON.parse(localStorage.getItem("isr_pontos_v1") || "{}");
      m[L + "|" + out.datas[1]] = { turma: L, data: out.datas[1], status: st, em: new Date().toISOString(), por: "Carla" };
      localStorage.setItem("isr_pontos_v1", JSON.stringify(m));
      return n();
    };
    out.antigoFeito = antigo("feito");
    out.antigoFalta = antigo("falta");
    out.antigoEscola = antigo("cancelada_escola");
    out.antigoEscolaTexto = (C.excecaoDaAula(L, out.datas[1]) || {}).texto;
    C.desfazerExcecaoDaAula(L, out.datas[1], "Gabi");
    // Cancelar aula: sai da conta
    C.marcarExcecaoDaAula(L, out.datas[1], "cancelada", { por: "Carla" });
    out.cancelada = n();
    out.canceladaTexto = C.excecaoDaAula(L, out.datas[1]).texto;
    out.totalCancelada = C.extratoDaFolha("Carla", "2026-12").total;
    C.desfazerExcecaoDaAula(L, out.datas[1], "Carla");
    out.desfeita = n();
    // Aluna cancelou em cima da hora: a aula fica marcada e continua paga
    C.marcarExcecaoDaAula(L, out.datas[1], "cancelada_aluna", { por: "Carla" });
    out.alunaCancelou = n();
    out.alunaCancelouTexto = (C.excecaoDaAula(L, out.datas[1]) || {}).texto;
    out.totalAlunaCancelou = C.extratoDaFolha("Carla", "2026-12").total;
    C.desfazerExcecaoDaAula(L, out.datas[1], "Carla");
    // registro antigo "cancelada" (sem v:2) era a aluna que desmarcou: paga
    out.antigoCancelada = antigo("cancelada");
    C.desfazerExcecaoDaAula(L, out.datas[1], "Gabi");
    // Remarcar: sem data é recusada; para o futuro sai do mês e aparece
    // na agenda no dia novo; para um dia que já passou conta nesse dia
    out.remSemData = C.marcarExcecaoDaAula(L, out.datas[2], "remarcada", {});
    C.marcarExcecaoDaAula(L, out.datas[2], "remarcada", { novaData: "2026-12-29" });
    out.remarcada = n();
    out.remarcadaTexto = C.excecaoDaAula(L, out.datas[2]).texto;
    out.dataNovaNaAgenda = C.agendaItens(20, "2026-12-15")
      .filter((i) => i.tipo === "aula" && i.turmaId === u.id).map((i) => i.data);
    C.marcarExcecaoDaAula(L, out.datas[2], "remarcada", { novaData: "2026-12-10" });
    out.remPassada = n();
    C.desfazerExcecaoDaAula(L, out.datas[2], "Carla");
    // Outra professora deu a aula: sai da Carla, entra na Adrielly, uma vez
    out.cobertasAntes = C.aulasCobertasNoMes("Adrielly", "2026-12").aulas;
    out.adrAntes = C.extratoDaFolha("Adrielly", "2026-12");
    out.subSemNome = C.marcarExcecaoDaAula(L, out.datas[0], "substituicao", {});
    C.marcarExcecaoDaAula(L, out.datas[0], "substituicao", { substituta: "Adrielly" });
    out.sub = n();
    out.subTexto = C.excecaoDaAula(L, out.datas[0]).texto;
    out.cobertasDepois = C.aulasCobertasNoMes("Adrielly", "2026-12").aulas;
    const adr = C.extratoDaFolha("Adrielly", "2026-12");
    out.adr = { antes: out.adrAntes.nSubs, depois: adr.nSubs, totalAntes: out.adrAntes.total, total: adr.total,
      texto: adr.texto };
    out.totalCarlaSub = C.extratoDaFolha("Carla", "2026-12").total;
    C.desfazerExcecaoDaAula(L, out.datas[0], "Carla");
    out.final = n();
    out.novembroDepois = C.aulasDadasNoMes(L, "2026-11", true).aulas;
    out.semCampoAntigo = !("semPonto" in C.extratoDaFolha("Carla", "2026-12"))
      && C.extratoDaFolha("Carla", "2026-12").podeAprovar === true;
    return out;
  });
  T("em dezembro a aula da agenda conta sem toque nem chamada",
    r.antes === r.datas.length && r.datas.length >= 3 && r.semChamada, r);
  T("não se grava mais 'feito'", r.feitoRecusado.ok === false, r.feitoRecusado);
  T("registro antigo 'feito' e 'falta' segue como aula dada",
    r.antigoFeito === r.antes && r.antigoFalta === r.antes, [r.antigoFeito, r.antigoFalta]);
  T("registro antigo 'cancelada pela escola' vale como Cancelada",
    r.antigoEscola === r.antes - 1 && r.antigoEscolaTexto === "Cancelada", [r.antigoEscola, r.antigoEscolaTexto]);
  T("Cancelar aula tira da conta", r.cancelada === r.antes - 1 && r.canceladaTexto === "Cancelada", r.cancelada);
  T("e o extrato perde R$ 85", r.totalCarlaAntes - r.totalCancelada === 85, [r.totalCarlaAntes, r.totalCancelada]);
  T("Desfazer volta a aula", r.desfeita === r.antes, r.desfeita);
  T("Aluna cancelou em cima da hora: marcada e continua paga",
    r.alunaCancelou === r.antes && r.alunaCancelouTexto === "Aluna cancelou em cima da hora" && r.totalAlunaCancelou === r.totalCarlaAntes,
    [r.alunaCancelou, r.alunaCancelouTexto, r.totalAlunaCancelou]);
  T("registro antigo 'cancelada' (aluna sem aviso) continua pago", r.antigoCancelada === r.antes, r.antigoCancelada);
  T("remarcar sem data nova é recusado", r.remSemData.ok === false, r.remSemData);
  T("remarcada para o futuro sai do mês", r.remarcada === r.antes - 1, r.remarcada);
  T("o status diz Remarcada para 29/12", r.remarcadaTexto === "Remarcada para 29/12", r.remarcadaTexto);
  T("e a data nova aparece na agenda", r.dataNovaNaAgenda.indexOf("2026-12-29") >= 0, r.dataNovaNaAgenda);
  T("remarcada para um dia que já passou conta nesse dia", r.remPassada === r.antes, r.remPassada);
  T("outra professora sem nome é recusada", r.subSemNome.ok === false, r.subSemNome);
  T("a substituição sai da titular", r.sub === r.antes - 1 && r.totalCarlaAntes - r.totalCarlaSub === 85,
    [r.sub, r.totalCarlaSub]);
  T("o status diz Dada por Adrielly", r.subTexto === "Dada por Adrielly", r.subTexto);
  T("e paga quem deu, uma vez", r.cobertasDepois === r.cobertasAntes + 1
    && r.adr.depois === r.adr.antes + 1 && r.adr.total - r.adr.totalAntes === 85, r.adr);
  T("o extrato de quem deu diz Substituição de Carla", /Substituição de Carla - /.test(r.adr.texto), r.adr.texto);
  T("tudo desfeito, a conta volta", r.final === r.antes, r.final);
  T("novembro continua contado pela régua antiga", r.novembroDepois === r.novembroAntes, r);
  T("o extrato não tem mais trava de aprovação", r.semCampoAntigo, "");

  console.log("\n— a chamada não mexe na folha —");
  const ch = await p.evaluate(() => {
    const C = window.ISRCRM;
    const u = C.turmasLista().filter((x) => x.teacher === "Carla" && /TUE/.test(x.turma))[0];
    const L = u.nivel + " · " + u.turma;
    const foto = () => { const f = C.folhaDoMes("2026-12");
      return JSON.stringify(f.pessoas.map((x) => [x.nome, x.nTotal, x.total, x.texto])); };
    const antes = foto();
    const d = C.aulasDaTurmaNoMes(L, "2026-12")[0].data;
    const alunas = C.alunasDaTurma(L);
    const pres = {}; alunas.forEach((a) => { pres[a.id] = "falta"; });
    C.salvarChamada(L, d, pres, "Carla", null, { topico: "teste" });          // todas faltaram
    C.salvarChamada(L, "2026-12-12", {}, "Carla", null, { topico: "sábado" }); // dia sem aula
    // a chamada da aluna particular também não conta aula
    const mar = C.getPessoas().filter((x) => x.nome === "Marcela Nunes")[0];
    const pp = {}; pp[mar.id] = "presente";
    C.salvarChamada("Particular · Marcela Nunes", "2026-12-14", pp, "Gabi", null, { topico: "x" });
    return { antes, depois: foto(), anotou: !!C.getPonto(L, d) };
  });
  T("salvar chamadas (turma e particular) não muda nenhum extrato", ch.antes === ch.depois, "");
  T("e não anota nada na aula", ch.anotou === false, "");

  console.log("\n— a aula particular conta pela agenda —");
  const pr = await p.evaluate(() => {
    const C = window.ISRCRM;
    const mar = C.getPessoas().filter((x) => x.nome === "Marcela Nunes")[0];
    const L = "Particular · Marcela Nunes";
    const grupo = () => C.extratoDaFolha("Gabi", "2026-12").grupos.filter((g) => g.turma === L)[0] || null;
    const out = {};
    out.semHorario = grupo();
    out.semHorarioTexto = C.extratoDaFolha("Gabi", "2026-12").texto;
    // horário fixo na ficha: sexta 10h → 04/12 e 11/12 (hoje é 15/12)
    C.updateParticular(mar.id, { horario: "FRI 10h", inicio: "2026-11-01" });
    out.fixo = grupo();
    // a série marcada vale mais que o horário fixo
    C.agendarSerieParticular(mar.id, { inicio: "2026-12-02", quantidade: 4, cadencia: "semanal", hora: "10:00" });
    out.serie = grupo();
    // cancelar uma tira da conta, e o extrato lista as datas
    C.marcarExcecaoDaAula(L, "2026-12-09", "cancelada", { por: "Gabi" });
    out.cancelada = grupo();
    const ex = C.extratoDaFolha("Gabi", "2026-12");
    out.texto = ex.texto;
    out.fora = ex.excecoes.map((e) => e.rotulo + " " + e.data + " " + e.texto);
    // outra professora deu: paga a Carla
    C.marcarExcecaoDaAula(L, "2026-12-02", "substituicao", { substituta: "Carla", por: "Gabi" });
    out.carlaSubs = C.extratoDaFolha("Carla", "2026-12").substituicoes
      .filter((s) => s.turma === L).map((s) => s.noLugarDe + " " + s.datas.join(","));
    out.depoisSub = grupo();
    return out;
  });
  T("sem horário no cadastro: aparece e conta zero",
    pr.semHorario && pr.semHorario.semHorario && pr.semHorario.n === 0, pr.semHorario);
  T("o texto diz 'sem horário no cadastro'", /Marcela Nunes - sem horário no cadastro/.test(pr.semHorarioTexto)
    || !/Marcela/.test(pr.semHorarioTexto), pr.semHorarioTexto);
  T("horário fixo da ficha: uma aula por semana até hoje",
    pr.fixo && pr.fixo.datas.join() === "2026-12-04,2026-12-11", pr.fixo);
  T("a série marcada vale: as aulas até hoje",
    pr.serie && pr.serie.datas.join() === "2026-12-02,2026-12-09", pr.serie);
  T("Cancelar aula tira a particular da conta", pr.cancelada && pr.cancelada.datas.join() === "2026-12-02", pr.cancelada);
  T("o extrato lista as datas da particular", /Marcela Nunes - 02\/12/.test(pr.texto), pr.texto);
  T("e a cancelada fica fora da conta", pr.fora.some((x) => /2026-12-09 Cancelada/.test(x)), pr.fora);
  T("outra professora deu a particular: paga quem deu", pr.carlaSubs.join() === "Gabi 2026-12-02"
    && !pr.depoisSub, [pr.carlaSubs, pr.depoisSub]);
  await ctx.close();

  console.log("\n— no Painel, a aula de hoje —");
  ({ ctx, p } = await abrir("ISR - Painel v3.dc.html",
    { nome: "Adrielly", perfil: "professora", papeis: ["professora"] }));
  const L = await p.evaluate(() => {
    const C = window.ISRCRM;
    const u = C.turmasLista().filter((x) => x.teacher === "Adrielly" && /TUE/.test(x.turma))[0];
    return u.nivel + " · " + u.turma;
  });
  let t = await texto(p);
  T("o Painel não fala em ponto, FEITO nem registro da aula",
    !/ponto|FEITO|Registro da aula|Registrar a aula/i.test(t), (t.match(/.{0,30}(ponto|FEITO|Registr).{0,30}/i) || [""])[0]);
  const abrirBtn = p.locator(".isr-excecao-abrir", { hasText: "Cancelar, remarcar ou substituir" });
  T("a aula de hoje tem o discreto Cancelar, remarcar ou substituir", await abrirBtn.count() >= 1, "");
  const cor = await abrirBtn.first().evaluate((e) => getComputedStyle(e).backgroundColor);
  T("e não é um botão coral", !/rgb\(252, 144, 130\)/.test(cor), cor);
  await abrirBtn.first().click();
  await p.waitForTimeout(400);
  const ops = await p.locator(".isr-excecao-op").allInnerTexts();
  T("o menu tem as quatro opções", ops.join(" | ") === "Cancelar aula | Remarcar para outro dia | Outra professora deu a aula | Aluna cancelou em cima da hora", ops);
  await p.locator(".isr-excecao-op", { hasText: "Cancelar aula" }).first().click();
  await p.waitForTimeout(500);
  let ex = await p.evaluate((l) => window.ISRCRM.excecaoDaAula(l, "2026-12-15"), L);
  T("Cancelar aula anota a aula", ex && ex.tipo === "cancelada" && ex.por === "Adrielly", ex);
  T("e a linha mostra Cancelada", (await p.locator(".isr-excecao-selo").allInnerTexts()).indexOf("Cancelada") >= 0, "");
  await p.locator(".isr-excecao-desfazer", { hasText: "Desfazer" }).first().click();
  await p.waitForTimeout(500);
  ex = await p.evaluate((l) => window.ISRCRM.excecaoDaAula(l, "2026-12-15"), L);
  T("Desfazer volta ao normal", !ex, ex);
  await abrirBtn.first().click();
  await p.waitForTimeout(300);
  await p.locator(".isr-excecao-op", { hasText: "Outra professora deu a aula" }).first().click();
  await p.waitForTimeout(300);
  await p.selectOption(".isr-excecao-substituta", "Carla");
  await p.waitForTimeout(500);
  T("Outra professora deu a aula pede quem, e mostra Dada por Carla",
    (await p.locator(".isr-excecao-selo").allInnerTexts()).indexOf("Dada por Carla") >= 0, "");
  t = await texto(p);
  T("o A fazer não pede para registrar a aula", !/Registrar a aula/.test(t), "");
  await ctx.close();
  ({ ctx, p } = await abrir("ISR - Painel v3.dc.html",
    { nome: "Adrielly", perfil: "professora", papeis: ["professora"] }, 390));
  T("o Painel cabe em 390px", (await sobra(p)) <= 0, await sobra(p));
  await ctx.close();

  console.log("\n— na Turma, Aula de hoje —");
  const tid = await (async () => {
    const o = await abrir("ISR - Painel v3.dc.html", { nome: "Adrielly", perfil: "professora", papeis: ["professora"] });
    const id = await o.p.evaluate(() => window.ISRCRM.turmasLista()
      .filter((x) => x.teacher === "Adrielly" && /TUE/.test(x.turma))[0].id);
    await o.ctx.close();
    return id;
  })();
  for (const largura of [1280, 390]) {
    ({ ctx, p } = await abrir("ISR - Turma v3.dc.html",
      { nome: "Adrielly", perfil: "professora", papeis: ["professora"] }, largura, "?id=" + tid + "&sub=aula"));
    t = await texto(p);
    T("[" + largura + "] a Turma não fala em ponto nem FEITO", !/ponto|FEITO|Registro da aula/i.test(t),
      (t.match(/.{0,30}(ponto|FEITO|Registro).{0,30}/i) || [""])[0]);
    await p.locator(".isr-excecao-abrir", { hasText: "Cancelar, remarcar ou substituir" }).first().click();
    await p.waitForTimeout(300);
    await p.locator(".isr-excecao-op", { hasText: "Remarcar para outro dia" }).first().click();
    await p.waitForTimeout(300);
    T("[" + largura + "] o menu aberto cabe na tela", (await sobra(p)) <= 0, await sobra(p));
    if (largura === 1280) {
      await p.locator(".isr-excecao-data").fill("2026-12-17");
      await p.waitForTimeout(500);
      T("Remarcar mostra Remarcada para 17/12",
        (await p.locator(".isr-excecao-selo").allInnerTexts()).indexOf("Remarcada para 17/12") >= 0,
        await p.locator(".isr-excecao-selo").allInnerTexts());
    }
    await ctx.close();
  }

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 3));
  await b.close();
  fim();
})();

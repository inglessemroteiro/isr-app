// O calendário do ciclo manda, e a chamada deixa de ser bloqueio.
//
// O QUE A ESCOLA DISSE
//
// "Essas são as datas das aulas. Isso deve sobressair os códigos, e
// corrigir em todas as turmas."
//
// O sistema fazia o contrário. A data de uma sessão futura era
// PROJETADA a partir de hoje, semana a semana; a de uma sessão passada
// só existia se alguém tivesse lançado a chamada daquele dia. Com isso
// uma aluna que teve a sessão 3 em novembro via "Sessão 1 · 14 de
// dezembro · ainda vai acontecer", e seis das sete gravações de uma
// turma não tinham onde entrar porque as chamadas não foram lançadas.
//
// A escola decide em que SEMANA cada sessão acontece. Isso vale para
// todas as turmas: o que muda é o dia de encontro de cada uma, e o
// sistema já sabe disso pelo nome da turma.
//
// O QUE ESTA SUÍTE GUARDA
//
//   — a tabela do planejamento é lida como a escola a escreve, com o
//     ano herdado da linha anterior e virando no fim do ano;
//   — a linha sem número de sessão é o recesso, e vira feriado;
//   — aplicar escreve a semana em todas as sessões daquele número, em
//     todos os programas;
//   — a data de cada turma é o dia de encontro dela dentro da semana,
//     e a sessão 3 cai na segunda numa turma e na terça noutra;
//   — a aula existe sem chamada nenhuma, e recebe gravação assim.
const { chromium } = require("playwright");
const P = require("./preparar.js");

const TABELA = [
  "1\t26 a 30 de outubro de 2026\tOur End of Year Dishes",
  "2\t2 a 6 de novembro\tMeet My Family",
  "3\t9 a 13 de novembro\tThe Story Behind the Dish",
  "8\t14 a 17 de dezembro\tMy 2027 List",
  "—\t18 de dezembro a 10 de janeiro\tRecesso",
  "9\t11 a 15 de janeiro de 2027\tMaking It Happen",
  "10\t18 a 22 de janeiro de 2027\tThe Traditions Showcase"
].join("\n");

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

  console.log("— a tabela é lida como a escola a escreve —");
  const lido = await p.evaluate((t) => window.ISRCRM.lerCalendarioColado(t), TABELA);
  const porN = {};
  (lido.linhas || []).forEach((x) => { porN[x.n] = x; });
  T("as seis sessões são lidas", (lido.linhas || []).length === 6, lido.linhas);
  T("a primeira traz o ano escrito",
    porN[1] && porN[1].ini === "2026-10-26" && porN[1].fim === "2026-10-30", porN[1]);
  T("a segunda herda o ano da anterior",
    porN[2] && porN[2].ini === "2026-11-02" && porN[2].fim === "2026-11-06", porN[2]);
  T("o título vem junto",
    porN[3] && porN[3].titulo === "The Story Behind the Dish", porN[3]);
  T("a semana que atravessa o mês é lida inteira",
    porN[8] && porN[8].ini === "2026-12-14" && porN[8].fim === "2026-12-17", porN[8]);
  T("a sessão de janeiro vira o ano",
    porN[9] && porN[9].ini === "2027-01-11", porN[9]);
  T("a linha sem número de sessão é o recesso",
    (lido.recessos || []).length === 1
    && lido.recessos[0].ini === "2026-12-18"
    && lido.recessos[0].fim === "2027-01-10", lido.recessos);
  T("nada ficou por entender", (lido.ignoradas || []).length === 0, lido.ignoradas);

  console.log("\n— aplicar vale para todas as turmas —");
  const aplicou = await p.evaluate((linhas) => {
    const C = window.ISRCRM;
    const turmas = (C.turmasLista() || [])
      .filter((x) => (C.planoSessoes(x.id) || []).length >= 8);
    const feito = C.definirCalendarioDoCiclo(linhas, { comTitulo: true });
    const porTurma = turmas.slice(0, 3).map((t) => {
      const d = C.datasDasSessoes(t.id, { encaixarPorOrdem: true });
      return { turma: t.turma, s3: d[3] ? d[3].data : "", s9: d[9] ? d[9].data : "",
        s10: d[10] ? d[10].data : "" };
    });
    return { feito: feito, porTurma: porTurma, quantas: turmas.length };
  }, lido.linhas);
  T("há mais de uma turma com plano na semente", aplicou.quantas >= 2, aplicou.quantas);
  T("as seis sessões foram escritas", aplicou.feito.sessoes === 6, aplicou.feito);
  T("em mais registros do que sessões, porque são vários programas",
    aplicou.feito.registros >= aplicou.feito.sessoes, aplicou.feito);
  T("toda turma recebeu a data da sessão 3",
    aplicou.porTurma.every((t) => !!t.s3), aplicou.porTurma);
  T("e ela cai dentro da semana de 9 a 13 de novembro",
    aplicou.porTurma.every((t) => t.s3 >= "2026-11-09" && t.s3 <= "2026-11-13"),
    aplicou.porTurma);
  T("a sessão 9 cai na semana de janeiro, depois do recesso",
    aplicou.porTurma.every((t) => t.s9 >= "2027-01-11" && t.s9 <= "2027-01-15"),
    aplicou.porTurma);
  T("e a 10 na semana seguinte",
    aplicou.porTurma.every((t) => t.s10 >= "2027-01-18" && t.s10 <= "2027-01-22"),
    aplicou.porTurma);

  console.log("\n— a aula existe sem chamada, e recebe gravação —");
  const semChamada = await p.evaluate(() => {
    const C = window.ISRCRM;
    const t = (C.turmasLista() || [])
      .filter((x) => (C.planoSessoes(x.id) || []).length >= 8)[0];
    const label = t.nivel + " · " + t.turma;
    const d = C.datasDasSessoes(t.id, { encaixarPorOrdem: true });
    const dataS3 = d[3] ? d[3].data : "";
    // nenhuma chamada nessa data
    const temChamada = !!C.getChamada(label, dataS3);
    // a pasta na ordem: o terceiro arquivo é a aula 3, que é esta
    const r = C.casarGravacoesComAulas(label, [
      { id: "1AAA", nome: "Turma - 2026/11/09 09:00 – Recording",
        link: "https://drive.google.com/file/d/1AAA/view" },
      { id: "1BBB", nome: "Turma - 2026/11/16 09:00 – Recording",
        link: "https://drive.google.com/file/d/1BBB/view" },
      { id: "1CCC", nome: "Turma - 2026/11/23 09:00 – Recording",
        link: "https://drive.google.com/file/d/1CCC/view" }
    ]);
    const feito = C.aplicarGravacoesDaPasta(r.casados);
    const g = C.gravacaoDaAula(label, dataS3);
    return { dataS3, temChamada, casados: r.casados.length,
      semAula: r.semAula.length, gravadas: feito.gravadas,
      naTerceira: (r.casados.filter((c) => c.n === 3)[0] || {}).data || "",
      link: g ? g.link : "" };
  });
  T("a sessão 3 tem data e não tem chamada",
    !!semChamada.dataS3 && semChamada.temChamada === false, semChamada);
  T("mesmo assim a gravação acha a aula",
    semChamada.casados === 3 && semChamada.semAula === 0, semChamada);
  T("a terceira gravação da pasta é a aula 3, na data do calendário",
    semChamada.naTerceira === semChamada.dataS3, semChamada);
  T("e fica publicada nela",
    semChamada.gravadas === 3 && /1CCC/.test(semChamada.link), semChamada);

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 2));
  await b.close();
  fim();
})();

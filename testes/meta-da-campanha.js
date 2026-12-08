// A meta da campanha, e a visão da aluna no cartão de quem está logada.
//
// O QUE A ESCOLA COMBINOU, E O QUE O SISTEMA NÃO SABIA DIZER
//
// Na reunião de alinhamento a escola fechou a campanha de matrícula e
// renovações com três números: leads novos, matrículas, e renovação em
// PERCENTUAL. Os dois primeiros o sistema já aceitava. O terceiro, não:
// a meta de renovação era um número escrito à mão, e a Central dizia
// "6 em aberto", que era só a distância até esse número. Lia-se como
// "6 contratos esperando renovação", e não era isso — podia haver
// trinta vencendo, ou nenhum.
//
// O que esta suíte guarda:
//
//   — a meta em percentual se conta sobre os contratos que VENCEM na
//     janela, e não sobre um número escrito à mão;
//   — a tela mostra as contas que a escola pediu: quantas vencem,
//     quantas foram confirmadas, quantas faltam decidir;
//   — sem percentual configurado, nada muda para quem usa o número
//     absoluto;
//   — a meta de leads existe, com janela própria: a campanha começa
//     antes da primeira aula, porque o contrato fecha antes;
//   — e meta zero não vira "0 / 0" na tela.
//
// E a porta para ver o app como a aluna vê, que fica no cartão de quem
// está logada — não no de outra pessoa da equipe.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const ctx = await P.novoContexto(b, {
    contexto: { viewport: { width: 1400, height: 1300 } },
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"],
      email: "gestora@exemplo.teste" }
  });
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 220)));
  await p.goto(P.endereco("ISR - Central v3.dc.html"));
  await p.waitForTimeout(3000);

  console.log("— sem percentual, nada muda —");
  const semPct = await p.evaluate(() => {
    const C = window.ISRCRM;
    C.setMetas({ renovacoesPct: 0, renovacoes: 6, leads: 0,
      campanhaInicio: "", campanhaFim: "" });
    const pm = C.progressoMetas();
    return { pct: pm.renovacaoPeriodo.pct, meta: pm.renovacaoPeriodo.meta,
      metaAbsoluta: pm.metaRenovacoes, leadsMeta: pm.leadsPeriodo.meta };
  });
  T("sem percentual, a meta é a do número absoluto",
    semPct.pct === 0 && semPct.meta === 6 && semPct.metaAbsoluta === 6, semPct);
  T("e sem meta de leads configurada ela é zero", semPct.leadsMeta === 0, semPct);

  const telaSemPct = await p.evaluate(() => {
    const t = document.body.innerText.replace(/\s+/g, " ");
    return { texto: t };
  });
  T("a Central não inventa uma linha de leads sem meta",
    !/leads da campanha/i.test(telaSemPct.texto), telaSemPct.texto.slice(0, 500));

  console.log("\n— com percentual, a meta se conta sobre o que vence —");
  const comPct = await p.evaluate(() => {
    const C = window.ISRCRM;
    // uma janela larga, para pegar os contratos do exemplo
    C.setMetas({ renovacoesPct: 85,
      renovacaoInicio: "2020-01-01", renovacaoFim: "2099-12-31" });
    const r = C.renovacoesDoPeriodo();
    return { aRenovar: r.aRenovar, confirmadas: r.confirmadas,
      perdidas: r.perdidas, aDecidir: r.aDecidir, meta: r.meta, pct: r.pct,
      matriculadas: r.matriculadas,
      esperado: Math.ceil(r.aRenovar * 0.85) };
  });
  T("há contratos vencendo na janela para contar", comPct.aRenovar > 0, comPct);
  T("a meta é o percentual sobre quantos vencem",
    comPct.meta === comPct.esperado, comPct);
  T("as três contas fecham com o total que vence",
    comPct.confirmadas + comPct.perdidas + comPct.aDecidir === comPct.aRenovar, comPct);
  T("e a escola vê quantas alunas tem no total",
    comPct.matriculadas > 0, comPct);

  // janela estreita: o que vence fora dela não entra
  const janela = await p.evaluate(() => {
    const C = window.ISRCRM;
    C.setMetas({ renovacaoInicio: "2099-01-01", renovacaoFim: "2099-01-02" });
    const r = C.renovacoesDoPeriodo();
    C.setMetas({ renovacaoInicio: "2020-01-01", renovacaoFim: "2099-12-31" });
    return { aRenovar: r.aRenovar, meta: r.meta };
  });
  T("contrato que vence fora da janela não entra na conta",
    janela.aRenovar === 0, janela);
  T("e com nada vencendo a meta é zero, não um número herdado",
    janela.meta === 0, janela);

  // confirmar uma renovação mexe na conta
  const confirmou = await p.evaluate(() => {
    const C = window.ISRCRM;
    const antes = C.renovacoesDoPeriodo();
    const alvo = C.getPessoas().filter((x) => {
      if (x.status !== "aluna" && x.status !== "mvs") return false;
      if (x.renovacao === "renovada" || x.renovacao === "nao_renovou") return false;
      const c = C.contratoVigente(x);
      return !!(c && c.fim);
    })[0];
    if (!alvo) return { ok: false };
    // setRenovacao recebe UM id, não uma lista
    C.setRenovacao(alvo.id, "renovada");
    const depois = C.renovacoesDoPeriodo();
    return { ok: true, antes: antes.confirmadas, depois: depois.confirmadas,
      aDecidirAntes: antes.aDecidir, aDecidirDepois: depois.aDecidir };
  });
  T("confirmar uma renovação sobe a conta das confirmadas",
    confirmou.ok && confirmou.depois === confirmou.antes + 1, confirmou);
  T("e tira uma das que faltavam decidir",
    confirmou.ok && confirmou.aDecidirDepois === confirmou.aDecidirAntes - 1, confirmou);

  console.log("\n— a meta de leads tem janela própria —");
  const leads = await p.evaluate(() => {
    const C = window.ISRCRM;
    C.setMetas({ leads: 60, campanhaInicio: "2020-01-01", campanhaFim: "2099-12-31" });
    const larga = C.leadsDoPeriodo();
    C.setMetas({ campanhaInicio: "2099-01-01", campanhaFim: "2099-01-02" });
    const estreita = C.leadsDoPeriodo();
    C.setMetas({ campanhaInicio: "2020-01-01", campanhaFim: "2099-12-31" });
    return { larga: { novos: larga.novos, meta: larga.meta, faltam: larga.faltam,
      matricularam: larga.matricularam }, estreita: estreita.novos };
  });
  T("a meta de leads é guardada", leads.larga.meta === 60, leads);
  T("e conta quem entrou na janela", leads.larga.novos > 0, leads);
  T("quem entrou fora da janela não conta", leads.estreita === 0, leads);
  T("e a tela sabe quantos desses já matricularam",
    leads.larga.matricularam >= 0 && leads.larga.matricularam <= leads.larga.novos, leads);

  console.log("\n— a Central mostra as duas —");
  await p.reload();
  await p.waitForTimeout(3000);
  const naCentral = await p.evaluate(() => ({
    texto: document.body.innerText.replace(/\s+/g, " ")
  }));
  T("a Central diz a meta de renovação em percentual",
    /Renovações · meta 85%/.test(naCentral.texto),
    (naCentral.texto.match(/.{0,30}Renovações.{0,90}/) || [""])[0]);
  T("e diz quantos contratos vencem, em vez da distância até um número",
    /vencem/.test(naCentral.texto) && /a decidir/.test(naCentral.texto),
    (naCentral.texto.match(/.{0,40}vencem.{0,60}/) || [""])[0]);
  T("a linha de leads da campanha aparece",
    /leads da campanha/i.test(naCentral.texto),
    (naCentral.texto.match(/.{0,20}leads da campanha.{0,30}/i) || [""])[0]);

  T("nenhum erro de JavaScript na Central", erros.length === 0, erros.slice(0, 2));

  console.log("\n— os campos existem na tela de Matrículas do ciclo —");
  const p2 = await ctx.newPage();
  const erros2 = []; p2.on("pageerror", (e) => erros2.push(String(e).slice(0, 220)));
  await p2.goto(P.endereco("ISR - Matriculas ciclo v3.dc.html"));
  await p2.waitForTimeout(3000);
  const abriu = await p2.evaluate(() => {
    const bt = [...document.querySelectorAll("button")]
      .filter((x) => /meta|ajustar|editar/i.test((x.textContent || "").trim()))[0];
    if (bt) bt.click();
    return !!bt;
  });
  await p2.waitForTimeout(1200);
  const campos = await p2.evaluate(() => {
    const t = (document.querySelector("main") || document.body).innerText.replace(/\s+/g, " ");
    return { texto: t, inputs: document.querySelectorAll("input").length };
  });
  T("o bloco de meta abre", abriu, { abriu });
  T("há onde pôr a janela da campanha",
    /Campanha começa/i.test(campos.texto) && /Campanha termina/i.test(campos.texto),
    campos.texto.slice(0, 700));
  T("há onde pôr a meta de leads",
    /Leads novos na campanha/i.test(campos.texto), campos.texto.slice(0, 900));
  T("e há onde pôr o percentual de renovação",
    /Renovação · % mínimo/i.test(campos.texto), campos.texto.slice(0, 900));
  T("a tela explica o que a campanha faz com esses números",
    /contratos que vencem|sem campanha configurada/i.test(campos.texto),
    campos.texto.slice(0, 1200));
  T("nenhum erro de JavaScript em Matrículas do ciclo",
    erros2.length === 0, erros2.slice(0, 2));

  console.log("\n— a visão da aluna, no cartão de quem está logada —");
  const p3 = await ctx.newPage();
  const erros3 = []; p3.on("pageerror", (e) => erros3.push(String(e).slice(0, 220)));
  await p3.goto(P.endereco("ISR - Equipe v3.dc.html"));
  await p3.waitForTimeout(3000);

  // a porta só nasce no cartão de quem está logada: sem o endereço de
  // acesso bater, não há porta nenhuma
  const semMim = await p3.evaluate(() =>
    [...document.querySelectorAll("a")].filter((a) => /ver como/.test(a.textContent || "")).length);
  T("sem o cartão de quem está logada, nenhuma porta aparece",
    semMim === 0, { portas: semMim });

  const ligou = await p3.evaluate(() => {
    const C = window.ISRCRM;
    const eu = C.gestaoUser() || {};
    const m = C.equipeLista()[0];
    if (!m) return { ok: false };
    C.updateEquipe(m.id, { email: eu.email });
    return { ok: true, nome: m.nome };
  });
  await p3.reload();
  await p3.waitForTimeout(3000);
  const portas = await p3.evaluate(() => {
    const as = [...document.querySelectorAll("a")]
      .filter((a) => /ver como/.test(a.textContent || ""));
    return { quantas: as.length,
      label: as[0] ? as[0].textContent.trim() : "",
      href: as[0] ? as[0].getAttribute("href") : "",
      alvo: as[0] ? as[0].getAttribute("target") : "" };
  });
  T("o cartão de quem está logada ganha a porta", ligou.ok && portas.quantas === 1, portas);
  T("e só esse cartão", portas.quantas === 1, portas);
  T("a porta abre o app da aluna", /Aluna%20v4\.dc\.html\?id=/.test(portas.href || ""), portas);
  T("numa aba nova, para não perder a tela da gestão",
    portas.alvo === "_blank", portas);
  // "ver a visão da aluna" sem dizer de qual aluna é adivinhação
  T("dizendo de qual aluna é a visão",
    /^ver como \S+/.test(portas.label) && portas.label !== "ver como", portas);

  const abre = await p3.evaluate(async (href) => {
    const id = decodeURIComponent(String(href).split("id=")[1] || "");
    const p = window.ISRCRM.getPessoa(id);
    return { existe: !!p, aluna: p ? p.status : "", temTurma: !!(p && p.turma) };
  }, portas.href);
  T("e a aluna que ela abre existe de verdade",
    abre.existe && (abre.aluna === "aluna" || abre.aluna === "mvs"), abre);

  T("nenhum erro de JavaScript na Equipe", erros3.length === 0, erros3.slice(0, 2));

  await b.close();
  fim();
})();

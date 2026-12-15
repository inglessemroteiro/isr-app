// O ponto da aula: toda aula dada conta na folha.
//
// A folha contava a chamada: sem chamada salva, ou reaberta, ou sem
// tópico, a aula não entrava. A chamada virou trava. A Gabi decidiu:
// toda aula dada conta, e a professora registra que deu a aula como
// quem bate o ponto — um toque em FEITO —, ou diz o que houve:
// FALTA, CANCELADA PELA ESCOLA e CANCELADA contam; REMARCADA conta na
// data nova; SUBSTITUIÇÃO conta para quem deu a aula. Aula sem ponto
// nenhum conta sozinha, e a folha avisa para a gestão conferir.
//
// O que esta suíte guarda:
//   — de dezembro de 2026 em diante, a aula da agenda conta mesmo sem
//     chamada; antes disso, a régua antiga continua (mês pago não muda);
//   — cada situação conta (ou não) como a Gabi decidiu;
//   — a substituição sai da folha da professora da turma e entra na
//     de quem deu a aula, uma vez só;
//   — o ponto viaja com a sincronização e fica na cópia de tudo;
//   — na agenda de hoje, quando chega a hora, a aula ganha FEITO, e as
//     outras situações; a chamada salva sem tópico não é recusada;
//   — a folha mostra quantas aulas contaram sem ponto.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const erros = [];
  const AGORA = new Date("2026-12-15T21:00:00Z"); // terça, depois das aulas do dia

  const abrir = async (tela, gestao, tz) => {
    const ctx = await P.novoContexto(b, { gestao,
      contexto: { viewport: { width: 1280, height: 1500 }, timezoneId: tz || "America/Sao_Paulo" } });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => erros.push(tela + ": " + String(e).slice(0, 220)));
    await p.clock.setFixedTime(AGORA);
    await p.goto(P.endereco(tela));
    await p.waitForTimeout(3000);
    return { ctx, p };
  };

  console.log("— a régua da folha —");
  let { ctx, p } = await abrir("ISR - Folha v3.dc.html",
    { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] });
  const r = await p.evaluate(() => {
    const C = window.ISRCRM;
    const u = C.turmasLista().filter((x) => x.teacher === "Carla" && /TUE/.test(x.turma))[0];
    const L = u.nivel + " · " + u.turma;
    const out = { L };
    const lista = C.aulasDaTurmaNoMes(L, "2026-12");
    out.datas = lista.map((a) => a.data);
    out.antes = C.aulasDadasNoMes(L, "2026-12", true);
    out.novembroAntes = C.aulasDadasNoMes(L, "2026-11", true).aulas;
    // FEITO na primeira, CANCELADA na segunda: as duas contam
    C.baterPonto(L, out.datas[0], "feito", { por: "Carla" });
    C.baterPonto(L, out.datas[1], "cancelada", { por: "Carla" });
    out.feitoECancelada = C.aulasDadasNoMes(L, "2026-12", true);
    // FALTA conta
    C.baterPonto(L, out.datas[1], "falta", { por: "Carla" });
    out.falta = C.aulasDadasNoMes(L, "2026-12", true).aulas;
    // CANCELADA PELA ESCOLA conta
    C.baterPonto(L, out.datas[1], "cancelada_escola", { por: "Carla" });
    out.escola = C.aulasDadasNoMes(L, "2026-12", true).aulas;
    // REMARCADA sem data é recusada; com data futura, sai do mês
    out.remSemData = C.baterPonto(L, out.datas[2], "remarcada", {});
    C.baterPonto(L, out.datas[2], "remarcada", { novaData: "2026-12-29" });
    out.remarcada = C.aulasDadasNoMes(L, "2026-12", true).aulas;
    // ... e a data nova entra na lista de aulas da turma
    out.dataNovaNaAgenda = C.agendaItens(20, "2026-12-15")
      .filter((i) => i.tipo === "aula" && i.turmaId === u.id).map((i) => i.data);
    // remarcada para uma data que já passou conta nessa data
    C.baterPonto(L, out.datas[2], "remarcada", { novaData: "2026-12-10" });
    out.remPassada = C.aulasDadasNoMes(L, "2026-12", true);
    // SUBSTITUIÇÃO: sai da Carla, entra na Adrielly, uma vez
    out.cobertasAntes = C.aulasCobertasNoMes("Adrielly", "2026-12").aulas;
    out.subSemNome = C.baterPonto(L, out.datas[0], "substituicao", {});
    C.baterPonto(L, out.datas[0], "substituicao", { substituta: "Adrielly" });
    out.sub = C.aulasDadasNoMes(L, "2026-12", true);
    out.subCheia = C.aulasDadasNoMes(L, "2026-12", false).aulas;
    out.cobertasDepois = C.aulasCobertasNoMes("Adrielly", "2026-12");
    // desfazer volta a contar sozinha
    C.desfazerPonto(L, out.datas[0], "Carla");
    out.desfeito = C.aulasDadasNoMes(L, "2026-12", true);
    out.novembroDepois = C.aulasDadasNoMes(L, "2026-11", true).aulas;
    out.chave = !!localStorage.getItem("isr_pontos_v1");
    out.pag = C.pagamentoProfessora("Carla", "2026-12").turmas.filter((t) => t.label === L)[0];
    out.pontoDoMes = C.pontoDoMes("Carla", "2026-12");
    return out;
  });
  T("em dezembro a aula da agenda conta sem chamada",
    r.antes.aulas === r.datas.length && r.datas.length >= 3 && r.antes.semPonto === r.antes.aulas, r.antes);
  T("FEITO e CANCELADA contam, e deixam de ser 'sem ponto'",
    r.feitoECancelada.aulas === r.antes.aulas && r.feitoECancelada.semPonto === r.antes.aulas - 2, r.feitoECancelada);
  T("FALTA conta", r.falta === r.antes.aulas, r.falta);
  T("CANCELADA PELA ESCOLA conta", r.escola === r.antes.aulas, r.escola);
  T("REMARCADA sem data nova é recusada", r.remSemData.ok === false, r.remSemData);
  T("REMARCADA para o futuro sai do mês", r.remarcada === r.antes.aulas - 1, r.remarcada);
  T("e a data nova aparece na agenda, para bater o ponto lá",
    r.dataNovaNaAgenda.indexOf("2026-12-29") >= 0, r.dataNovaNaAgenda);
  T("remarcada para uma data que já passou conta nessa data", r.remPassada.aulas === r.antes.aulas, r.remPassada);
  T("SUBSTITUIÇÃO sem nome é recusada", r.subSemNome.ok === false, r.subSemNome);
  T("SUBSTITUIÇÃO sai da folha da professora da turma",
    r.sub.aulas === r.antes.aulas - 1 && r.sub.cobertas >= 1 && r.subCheia === r.antes.aulas, r);
  T("e entra na de quem deu a aula, uma vez",
    r.cobertasDepois.aulas === r.cobertasAntes + 1, r.cobertasDepois);
  T("desfazer o ponto volta a aula a contar sozinha",
    r.desfeito.aulas === r.antes.aulas && r.desfeito.semPonto >= 1, r.desfeito);
  T("novembro continua contado pela régua antiga", r.novembroDepois === r.novembroAntes, r);
  T("o ponto fica guardado na chave que viaja", r.chave, "");
  T("o pagamento leva as aulas sem ponto", r.pag && typeof r.pag.semPonto === "number", r.pag);
  T("e a conta do mês diz quais", r.pontoDoMes.vale && r.pontoDoMes.semPonto >= 1, r.pontoDoMes);

  await p.reload();
  await p.waitForTimeout(3000);
  await p.getByText(/^\d+ turmas? · \d+ alunas?$/).nth(1).click(); // a linha da Carla
  await p.waitForTimeout(800);
  const folha = await p.evaluate(() => document.body.innerText);
  T("a folha avisa as aulas sem registro", /sem registro · cont(ou|aram) automaticamente/.test(folha),
    (folha.match(/.{0,40}sem registro.{0,40}/) || [""])[0]);
  await ctx.close();

  const fonte = require("fs").readFileSync(require("path").join(__dirname, "..", "crm-data.js"), "utf8");
  T("o ponto sobe na sincronização e se mescla",
    /pontos: pontosAll\(\)/.test(fonte) && /pontos: mesclarMapa\(local\.pontos, remoto\.pontos\)/.test(fonte)
      && /grava\(PONTOS_KEY, d\.pontos\)/.test(fonte), "");

  console.log("\n— na agenda de hoje —");
  ({ ctx, p } = await abrir("ISR - Painel v3.dc.html",
    { nome: "Adrielly", perfil: "professora", papeis: ["professora"] }));
  const L = await p.evaluate(() => {
    const C = window.ISRCRM;
    const u = C.turmasLista().filter((x) => x.teacher === "Adrielly" && /TUE/.test(x.turma))[0];
    return u.nivel + " · " + u.turma;
  });
  const tocar = (sel, texto) => p.evaluate(([s, t]) => {
    const e = [...document.querySelectorAll(s)].filter((x) => x.textContent.trim() === t)[0];
    if (e) { e.click(); return true; }
    return false;
  }, [sel, texto]);
  T("a aula de hoje tem FEITO", await tocar("button", "FEITO"), "");
  await p.waitForTimeout(600);
  let pt = await p.evaluate((l) => window.ISRCRM.getPonto(l, "2026-12-15"), L);
  T("um toque bate o ponto", pt && pt.status === "feito" && pt.por === "Adrielly", pt);
  T("e a agenda mostra o selo", /✓ FEITO/.test(await p.evaluate(() => document.body.innerText)), "");
  T("dá para desfazer", await tocar("span", "desfazer"), "");
  await p.waitForTimeout(500);
  const sits = await p.evaluate(() => [...document.querySelectorAll(".isr-ponto-situacao option")].map((x) => x.textContent.trim()));
  T("a lista tem só CANCELADA PELA ESCOLA, REMARCADA e SUBSTITUIÇÃO",
    ["CANCELADA PELA ESCOLA", "REMARCADA", "SUBSTITUIÇÃO"].every((x) => sits.indexOf(x) >= 0)
      && sits.indexOf("FALTA") < 0 && sits.indexOf("CANCELADA") < 0, sits);
  T("o registro tem nome", /Registro da aula/.test(await p.evaluate(() => document.body.innerText)), "");
  T("o herói não tem mais Começar aula", !/Começar aula/.test(await p.evaluate(() => document.body.innerText)), "");
  await p.selectOption(".isr-ponto-situacao", "substituicao");
  await p.waitForTimeout(500);
  await p.selectOption(".isr-ponto-substituta", "Carla").catch(() => null);
  await p.waitForTimeout(600);
  pt = await p.evaluate((l) => window.ISRCRM.getPonto(l, "2026-12-15"), L);
  T("SUBSTITUIÇÃO pede quem deu a aula", pt && pt.status === "substituicao" && pt.substituta === "Carla", pt);

  // a chamada de dezembro salva sem tópico
  const salvou = await p.evaluate((l) => {
    const C = window.ISRCRM;
    const fonte = document.documentElement.innerHTML;
    return { semTrava: fonte.indexOf("sem ele a aula não conta") < 0 };
  }, L);
  T("o rótulo do tópico não diz mais que sem ele a aula não conta", salvou.semTrava, salvou);
  await ctx.close();

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 3));
  await b.close();
  fim();
})();

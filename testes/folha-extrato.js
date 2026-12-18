// A folha por extrato: R$ 85 por aula, fixo R$ 300 e o valor mensal da
// outra função, contados SÓ pelo ponto da professora.
//
// O que esta suíte guarda:
//   — o total do extrato é aulas × 85 + fixo 300 + valor mensal da
//     outra função (comercial) + ajustes (bônus, outro valor, desconto);
//   — o texto copiado para o WhatsApp tem o formato da operação;
//   — aprovar → reabrir → aprovar → marcar como paga, e o reabrir fica
//     no histórico com quem e quando;
//   — aula sem ponto trava a aprovação até ser incluída ou tirada;
//   — a chamada (presença das alunas) não mexe na folha: nem cria aula,
//     nem tira o "sem ponto";
//   — no celular (390 px) nada passa da largura da tela.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const erros = [];
  const AGORA = new Date("2026-12-18T21:00:00Z");
  const MES = "2026-12";

  const abrir = async (viewport) => {
    const ctx = await P.novoContexto(b, {
      contexto: { viewport, deviceScaleFactor: 1, timezoneId: "America/Sao_Paulo",
        permissions: ["clipboard-read", "clipboard-write"] },
      gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora", "professora"] } });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => erros.push(String(e).slice(0, 220)));
    await p.clock.setFixedTime(AGORA);
    await p.goto(P.endereco("ISR - Folha v3.dc.html"));
    await p.waitForTimeout(2500);
    return { ctx, p };
  };

  console.log("— o extrato —");
  let { ctx, p } = await abrir({ width: 1440, height: 900 });
  const r = await p.evaluate((MES) => {
    const C = window.ISRCRM;
    const out = {};
    const eq = C.equipeLista().filter((m) => m.nome === "Carla")[0];
    C.updateEquipe(eq.id, { valorTipo: "mensal", valor: 1200, moeda: "R$" });
    // Carla bate o ponto de todas as aulas dela; a primeira é CANCELADA
    // (conta) e uma é REMARCADA para o futuro (não conta)
    let ex = C.extratoDaFolha("Carla", MES);
    out.semPontoAntes = ex.semPonto.length;
    ex.semPonto.forEach((a, i) => {
      const turma = a.turma, data = a.data;
      if (i === 1) C.baterPonto(turma, data, "remarcada", { novaData: "2026-12-30", por: "Carla" });
      else C.baterPonto(turma, data, i === 0 ? "cancelada" : "feito", { por: "Carla" });
    });
    // Carla dá uma aula da Adrielly
    const uA = C.turmasLista().filter((u) => u.teacher === "Adrielly")[0];
    const LA = uA.nivel + " · " + uA.turma;
    const dA = C.extratoDaFolha("Adrielly", MES).semPonto.filter((a) => a.turma === LA)[0].data;
    C.baterPonto(LA, dA, "substituicao", { substituta: "Carla", por: "Adrielly" });
    out.adriellyPerdeu = C.extratoDaFolha("Adrielly", MES).aulas.every((a) => !(a.turma === LA && a.data === dA));
    // ajustes
    out.semMotivo = C.ajustarFolha("Carla", MES, { tipo: "bonus", valor: "50", motivo: "" });
    C.ajustarFolha("Carla", MES, { tipo: "bonus", valor: "301", motivo: "meta do mês" });
    C.ajustarFolha("Carla", MES, { tipo: "desconto", valor: "20", motivo: "material" });
    ex = C.extratoDaFolha("Carla", MES);
    out.ex = { nAulas: ex.nAulas, nSubs: ex.nSubs, nTotal: ex.nTotal, total: ex.total, semPonto: ex.semPonto.length,
      fixo: ex.fixo, outros: ex.outros, texto: ex.texto, rotuloA: uA.nivel + " " + uA.turma, dA };
    out.esperado = ex.nTotal * 85 + 1200 + 301 - 20 + 300;
    // a chamada não mexe na folha: uma chamada num sábado não vira
    // aula, e chamada numa aula sem ponto não tira o "sem ponto"
    const uR = C.turmasLista().filter((u) => u.teacher === "Ricky")[0];
    const LR = uR.nivel + " · " + uR.turma;
    const antesR = C.extratoDaFolha("Ricky", MES);
    C.salvarChamada(LR, "2026-12-12", {}, "Ricky", null, { topico: "teste" });
    C.salvarChamada(LR, antesR.semPonto[0].data, {}, "Ricky", null, { topico: "teste" });
    const depoisR = C.extratoDaFolha("Ricky", MES);
    out.chamada = { antes: [antesR.nTotal, antesR.semPonto.length], depois: [depoisR.nTotal, depoisR.semPonto.length] };
    out.fonte = String(C.extratoDaFolha) + String(C.folhaDoMes);
    return out;
  }, MES);
  T("ajuste sem motivo é recusado", r.semMotivo.ok === false, r.semMotivo);
  T("Carla bateu o ponto de tudo: nenhuma aula sem ponto", r.semPontoAntes > 2 && r.ex.semPonto === 0, r.ex);
  T("REMARCADA para o futuro não conta; CANCELADA conta",
    r.ex.nAulas === r.semPontoAntes - 1, [r.ex.nAulas, r.semPontoAntes]);
  T("a substituição entra na Carla e sai da Adrielly", r.ex.nSubs === 1 && r.adriellyPerdeu, r.ex);
  T("fixo de R$ 300", r.ex.fixo === 300, r.ex.fixo);
  T("o valor mensal do comercial vira a linha Comercial",
    r.ex.outros.length === 1 && r.ex.outros[0].label === "Comercial" && r.ex.outros[0].valor === 1200, r.ex.outros);
  T("total = aulas × 85 + comercial + bônus − desconto + fixo", r.ex.total === r.esperado, [r.ex.total, r.esperado]);
  T("a chamada não cria aula nem tira o 'sem ponto'",
    r.chamada.antes.join() === r.chamada.depois.join(), r.chamada);
  T("o extrato não lê a chamada", !/chamada/i.test(r.fonte.replace(/\/\/[^\n]*/g, "")), "");

  const n = r.ex.nTotal;
  const linhas = r.ex.texto.split("\n");
  T("texto: nome em negrito e fixo", linhas[0] === "*Carla*" && linhas[1] === "Fixo R$ 300,00", linhas.slice(0, 2));
  T("texto: Aulas: e uma linha por turma com as datas",
    linhas[3] === "Aulas:" && linhas.some((l) => / - \d{2}\/12(, \d{2}\/12)*$/.test(l)), linhas.slice(3, 7));
  T("texto: a substituição com de quem e a data",
    linhas.indexOf("Substituição de Adrielly - " + r.ex.rotuloA + " (" + r.ex.dA.slice(8, 10) + "/12)") >= 0, linhas);
  T("texto: total de aulas", linhas.indexOf(n + " aulas no total") >= 0, n);
  const fmt = (v) => "R$ " + v.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const conta = n + " x 85 = " + fmt(n * 85) + " + R$ 1.200,00 comercial + R$ 301,00 bônus - R$ 20,00 desconto + R$ 300,00 fixo";
  T("texto: a conta no formato da operação", linhas.indexOf(conta) >= 0, [conta, linhas[linhas.length - 2]]);
  T("texto: o total em negrito por último", linhas[linhas.length - 1] === "*Total de " + fmt(r.esperado) + "*",
    linhas[linhas.length - 1]);

  await p.reload();
  await p.waitForTimeout(2500);
  await p.locator('[data-pessoa="Carla"]').click();
  await p.waitForTimeout(500);
  const totTela = await p.locator('[data-teste="total-extrato"]').innerText();
  T("a tela mostra o mesmo total", totTela === fmt(r.esperado), totTela);
  T("as linhas da conta aparecem", await p.locator('[data-teste="conta"]').innerText()
    .then((t) => /Comercial/.test(t) && /Bônus/.test(t) && /meta do mês/.test(t) && /Desconto/.test(t) && /Fixo/.test(t)), "");

  await p.getByRole("button", { name: "Copiar para o WhatsApp" }).click();
  await p.waitForTimeout(400);
  const copiado = await p.evaluate(() => navigator.clipboard.readText());
  T("copiar põe o texto na área de transferência", copiado === r.ex.texto, copiado.slice(0, 80));
  T("e o botão diz Copiado", await p.getByRole("button", { name: "Copiado" }).count() === 1, "");

  // aprovar → reabrir → aprovar → marcar como paga
  const status = () => p.locator('[data-teste="status"]').innerText();
  await p.getByRole("button", { name: "Aprovar", exact: true }).click();
  await p.waitForTimeout(300);
  T("aprovada", await status() === "Aprovada", await status());
  T("aprovada não tem Ajustar", await p.getByRole("button", { name: "Ajustar" }).count() === 0, "");
  await p.getByRole("button", { name: "Reabrir" }).click();
  await p.waitForTimeout(300);
  T("reaberta volta a rascunho", await status() === "Rascunho", await status());
  const hist = await p.evaluate((MES) => window.ISRCRM.extratoDaFolha("Carla", MES).hist, MES);
  T("o reabrir fica registrado com quem e quando",
    hist.some((h) => h.acao === "reaberta" && h.por === "Gabi" && /^\d{4}-/.test(h.em)), hist);
  await p.getByRole("button", { name: "Aprovar", exact: true }).click();
  await p.waitForTimeout(300);
  await p.getByRole("button", { name: "Marcar como paga" }).click();
  await p.waitForTimeout(300);
  T("o pagamento pede valor, conta e data", await p.locator('[data-teste="pagar"]').count() === 1, "");
  await p.locator('[data-teste="pagar"] select[aria-label="Conta"]').selectOption("asaas");
  await p.getByRole("button", { name: "Confirmar pagamento" }).click();
  await p.waitForTimeout(400);
  T("paga", /^Paga \d{2}\/\d{2}$/.test(await status()), await status());
  const pago = await p.evaluate((MES) => {
    const m = JSON.parse(localStorage.getItem("isr_folha_paga_v1") || "{}")[MES + "|Carla"];
    const cx = window.ISRCRM.folhaNoCaixa(MES).filter((x) => x.pessoa === "Carla" && x.origem === "folha")[0];
    const f = window.ISRCRM.folhaDoMes(MES);
    return { m, cx, jaPago: f.totalPago, estado: !!localStorage.getItem("isr_folha_estado_v1") };
  }, MES);
  T("a marca de paga fica no armazenamento de sempre, com conta e moeda",
    pago.m && pago.m.valor === r.esperado && pago.m.conta === "asaas" && pago.m.moeda === "R$", pago.m);
  T("o Caixa vê a folha da Carla numa linha só", pago.cx && pago.cx.valor === r.esperado, pago.cx);
  T("Já pago soma o extrato", pago.jaPago === r.esperado, pago.jaPago);
  T("aprovação e ajustes ficam na chave nova", pago.estado, "");
  const jaPagoTela = await p.locator('[data-teste="ja-pago"]').innerText();
  T("o número Já pago na tela", jaPagoTela === fmt(r.esperado), jaPagoTela);

  // aula sem ponto trava a aprovação
  await p.locator('[data-pessoa="Ricky"]').click();
  await p.waitForTimeout(300);
  T("o aviso de aulas sem ponto aparece no topo", await p.locator('[data-teste="sem-ponto"]').count() === 1, "");
  await p.getByRole("button", { name: "Aprovar", exact: true }).click();
  await p.waitForTimeout(300);
  T("com aula sem ponto, não aprova", await status() === "Rascunho"
    && /sem ponto/.test(await p.locator('[role="alert"]').innerText()), await status());
  // decide uma por uma
  for (let i = 0; i < 20; i++) {
    const inc = p.locator('[data-teste="sem-ponto"] button', { hasText: "Incluir" });
    if (!(await inc.count())) break;
    await inc.first().click();
    await p.waitForTimeout(150);
  }
  await p.getByRole("button", { name: "Aprovar", exact: true }).click();
  await p.waitForTimeout(300);
  T("depois de decidir, aprova", await status() === "Aprovada", await status());
  await ctx.close();

  const fonte = require("fs").readFileSync(require("path").join(__dirname, "..", "crm-data.js"), "utf8");
  T("a aprovação e os ajustes viajam no sync e entram na cópia",
    /folhaEstado: folhaEstadoAll\(\)/.test(fonte) && /folhaEstado: mesclarMapa\(local\.folhaEstado, remoto\.folhaEstado\)/.test(fonte)
      && /grava\(FOLHA_ESTADO_KEY, d\.folhaEstado\)/.test(fonte) && /"isr_folha_estado_v1"/.test(fonte), "");

  console.log("\n— no celular —");
  ({ ctx, p } = await abrir({ width: 390, height: 844 }));
  const largura = () => p.evaluate(() => document.documentElement.scrollWidth);
  T("a lista cabe na tela", await largura() <= 390, await largura());
  T("a lista vem primeiro", await p.locator('[data-teste="extrato"]').isVisible() === false, "");
  await p.locator('[data-pessoa="Carla"]').click();
  await p.waitForTimeout(400);
  T("o extrato abre por cima da lista",
    await p.locator('[data-teste="extrato"]').isVisible() && !(await p.locator('[data-pessoa="Carla"]').isVisible()), "");
  T("o extrato cabe na tela", await largura() <= 390, await largura());
  await p.getByRole("button", { name: "Ajustar" }).click();
  await p.waitForTimeout(300);
  T("a gaveta de ajustes cabe na tela", await largura() <= 390, await largura());
  await p.getByRole("button", { name: "Fechar" }).click();
  await p.getByRole("button", { name: /Voltar para a lista/ }).click();
  await p.waitForTimeout(300);
  T("voltar mostra a lista de novo", await p.locator('[data-pessoa="Carla"]').isVisible(), "");
  await ctx.close();

  T("nenhum erro de página", erros.length === 0, erros);
  await b.close();
  fim();
})();

// A folha por extrato: R$ 85 por aula, fixo R$ 300 e o valor mensal da
// outra função. Toda aula marcada na agenda conta; só as exceções
// anotadas (cancelada, remarcada, outra professora deu) mudam a conta.
//
// O que esta suíte guarda:
//   — o total do extrato é aulas × 85 + fixo 300 + valor mensal da
//     outra função (comercial) + ajustes (bônus, outro valor, desconto);
//   — o texto copiado para o WhatsApp tem o formato da operação;
//   — aprovar → reabrir → aprovar → marcar como paga, e o reabrir fica
//     no histórico com quem e quando;
//   — nada trava a aprovação: a aula marcada já conta;
//   — cada data do extrato abre "Cancelar aula", "Remarcar para outro
//     dia" e "Outra professora deu a aula", com Desfazer;
//   — a chamada (presença das alunas) não mexe na folha;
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
    // Carla não faz nada nas aulas dela: todas contam. Uma foi
    // cancelada (sai) e uma remarcada para o futuro (sai do mês).
    let ex = C.extratoDaFolha("Carla", MES);
    out.nAntes = ex.nAulas;
    out.semAcao = ex.nAulas > 2;
    C.marcarExcecaoDaAula(ex.aulas[0].turma, ex.aulas[0].data, "cancelada", { por: "Carla" });
    C.marcarExcecaoDaAula(ex.aulas[1].turma, ex.aulas[1].data, "remarcada", { novaData: "2026-12-30", por: "Carla" });
    // Carla dá uma aula da Adrielly
    const uA = C.turmasLista().filter((u) => u.teacher === "Adrielly")[0];
    const LA = uA.nivel + " · " + uA.turma;
    const dA = C.extratoDaFolha("Adrielly", MES).aulas.filter((a) => a.turma === LA)[0].data;
    C.marcarExcecaoDaAula(LA, dA, "substituicao", { substituta: "Carla", por: "Adrielly" });
    out.adriellyPerdeu = C.extratoDaFolha("Adrielly", MES).aulas.every((a) => !(a.turma === LA && a.data === dA));
    // ajustes
    out.semMotivo = C.ajustarFolha("Carla", MES, { tipo: "bonus", valor: "50", motivo: "" });
    C.ajustarFolha("Carla", MES, { tipo: "bonus", valor: "301", motivo: "meta do mês" });
    C.ajustarFolha("Carla", MES, { tipo: "desconto", valor: "20", motivo: "material" });
    ex = C.extratoDaFolha("Carla", MES);
    out.ex = { nAulas: ex.nAulas, nSubs: ex.nSubs, nTotal: ex.nTotal, total: ex.total,
      fixo: ex.fixo, outros: ex.outros, texto: ex.texto, rotuloA: uA.nivel + " " + uA.turma, dA };
    out.esperado = ex.nTotal * 85 + 1200 + 301 - 20 + 300;
    // a chamada não mexe na folha: uma chamada num sábado não vira
    // aula, e todas faltando numa aula não tira a aula
    const uR = C.turmasLista().filter((u) => u.teacher === "Ricky")[0];
    const LR = uR.nivel + " · " + uR.turma;
    const antesR = C.extratoDaFolha("Ricky", MES);
    C.salvarChamada(LR, "2026-12-12", {}, "Ricky", null, { topico: "teste" });
    const faltas = {}; C.alunasDaTurma(LR).forEach((a) => { faltas[a.id] = "falta"; });
    C.salvarChamada(LR, antesR.aulas[0].data, faltas, "Ricky", null, { topico: "teste" });
    const depoisR = C.extratoDaFolha("Ricky", MES);
    out.chamada = { antes: [antesR.nTotal, antesR.total], depois: [depoisR.nTotal, depoisR.total] };
    out.fonte = String(C.extratoDaFolha) + String(C.folhaDoMes);
    return out;
  }, MES);
  T("ajuste sem motivo é recusado", r.semMotivo.ok === false, r.semMotivo);
  T("as aulas marcadas contam sem a Carla fazer nada", r.semAcao, r.nAntes);
  T("cancelada e remarcada para o futuro saem da conta",
    r.ex.nAulas === r.nAntes - 2, [r.ex.nAulas, r.nAntes]);
  T("a substituição entra na Carla e sai da Adrielly", r.ex.nSubs === 1 && r.adriellyPerdeu, r.ex);
  T("fixo de R$ 300", r.ex.fixo === 300, r.ex.fixo);
  T("o valor mensal do comercial vira a linha Comercial",
    r.ex.outros.length === 1 && r.ex.outros[0].label === "Comercial" && r.ex.outros[0].valor === 1200, r.ex.outros);
  T("total = aulas × 85 + comercial + bônus − desconto + fixo", r.ex.total === r.esperado, [r.ex.total, r.esperado]);
  T("a chamada não cria nem tira aula",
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

  // nada trava a aprovação; cada data abre as exceções
  await p.locator('[data-pessoa="Ricky"]').click();
  await p.waitForTimeout(300);
  const tFolha = await p.evaluate(() => document.querySelector("main").innerText);
  T("a folha não fala em ponto", !/ponto/i.test(tFolha), (tFolha.match(/.{0,30}ponto.{0,30}/i) || [""])[0]);
  const totR = async () => p.locator('[data-teste="total-extrato"]').innerText();
  const antesTot = await totR();
  const dia = p.locator('[data-teste="extrato"] .fo-dia').first();
  T("as datas do extrato são tocáveis", await p.locator('[data-teste="extrato"] .fo-dia').count() >= 2, "");
  await dia.click();
  await p.waitForTimeout(300);
  const ops = await p.locator('[data-teste="menu-excecao"] .fo-exc-op').allInnerTexts();
  T("a data abre as três exceções",
    ops.join(" | ") === "Cancelar aula | Remarcar para outro dia | Outra professora deu a aula | Aluna cancelou em cima da hora", ops);
  await p.locator('[data-teste="menu-excecao"] .fo-exc-op', { hasText: "Cancelar aula" }).click();
  await p.waitForTimeout(400);
  const fmtN = (s) => parseFloat(s.replace(/[^\d,]/g, "").replace(",", "."));
  T("Cancelar aula tira R$ 85 do extrato", fmtN(antesTot) - fmtN(await totR()) === 85, [antesTot, await totR()]);
  T("e a aula aparece fora da conta como Cancelada",
    /Cancelada/.test(await p.locator('[data-teste="fora"]').first().innerText()), "");
  await p.locator('[data-teste="fora"] .fo-desfazer').first().click();
  await p.waitForTimeout(400);
  T("Desfazer devolve a aula", await totR() === antesTot, [antesTot, await totR()]);
  await p.locator('[data-teste="extrato"] .fo-dia').first().click();
  await p.waitForTimeout(300);
  await p.locator('[data-teste="menu-excecao"] .fo-exc-op', { hasText: "Outra professora deu a aula" }).click();
  await p.waitForTimeout(300);
  await p.locator('[data-teste="menu-excecao"] select').selectOption("Adrielly");
  await p.waitForTimeout(400);
  T("Outra professora deu a aula mostra Dada por Adrielly",
    /Dada por Adrielly/.test(await p.locator('[data-teste="fora"]').first().innerText()), "");
  await p.locator('[data-teste="fora"] .fo-desfazer').first().click();
  await p.waitForTimeout(300);
  await p.getByRole("button", { name: "Aprovar", exact: true }).click();
  await p.waitForTimeout(300);
  T("aprova direto, sem conferir aula por aula", await status() === "Aprovada", await status());
  T("aprovada, as datas viram texto", await p.locator('[data-teste="extrato"] .fo-dia').count() === 0, "");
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
  await p.locator('[data-teste="extrato"] .fo-dia').first().click();
  await p.waitForTimeout(300);
  await p.locator('[data-teste="menu-excecao"] .fo-exc-op', { hasText: "Outra professora deu a aula" }).click();
  await p.waitForTimeout(300);
  T("o menu de exceção cabe na tela", await largura() <= 390, await largura());
  await p.locator('[data-teste="menu-excecao"] button', { hasText: "Fechar" }).click();
  await p.waitForTimeout(200);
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

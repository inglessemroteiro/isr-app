// O acordo que a escola faz com uma aluna cabe no contrato dela.
//
// O QUE A ESCOLA PEDIU
//
// "no app eu não consigo alterar e incluir o acordo que fizemos com a
// Ana Paula." O contrato nascia na matrícula e, depois, só o VALOR de
// cada parcela podia ser ajustado. Acordo que muda quantas parcelas
// são, ou quando cada uma vence, não cabia em lugar nenhum — e o que
// foi combinado vivia na memória de quem combinou.
//
// Não é um ajuste para uma aluna: é o mecanismo, para qualquer uma.
//
// O QUE ESTA SUÍTE GUARDA
//
//   — acrescentar uma parcela, e o total refazer-se;
//   — tirar uma parcela do acordo, e ela continuar à vista, apagada,
//     com o caminho de volta: sumir com ela escondia o que o acordo
//     fez, e desfazer um engano exigiria refazer o contrato;
//   — o vencimento por parcela, que o dia fixo do contrato não dava;
//   — o combinado escrito, com quem escreveu e quando;
//   — e a trava: parcela PAGA não se mexe. Ela é dinheiro que já
//     entrou, e mudá-la desfaria o Caixa sem desfazer o pagamento.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const ctx = await P.novoContexto(b, {
    contexto: { viewport: { width: 1400, height: 1400 } },
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] }
  });
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 220)));
  await p.goto(P.endereco("ISR - Alunas v3.dc.html"));
  await p.waitForTimeout(3000);

  const cen = await p.evaluate(() => {
    const C = window.ISRCRM;
    const alvo = C.getPessoas().filter((x) => {
      const c = (x.contratos || [])[0];
      return c && (c.meses || []).filter((m) => !m.pago && !m.cancelada).length >= 3;
    })[0];
    if (!alvo) return { ok: false };
    const c = alvo.contratos[0];
    const abertas = (c.meses || []).filter((m) => !m.pago && !m.cancelada);
    return { ok: true, id: alvo.id, nome: alvo.nome,
      parcelas: (c.meses || []).length,
      primeira: abertas[0].key, label: abertas[0].label,
      paga: ((c.meses || []).filter((m) => m.pago)[0] || {}).key || "",
      total: C.somaDoContrato(c) };
  });
  T("há uma aluna com contrato para trabalhar", cen.ok, cen);
  if (!cen.ok) { await b.close(); fim(); return; }

  console.log("— acrescentar uma parcela —");
  const juntou = await p.evaluate((c) => {
    const C = window.ISRCRM;
    C.addParcela(c.id, { key: "2099-03", valor: "500" }, 0);
    const ct = C.getPessoa(c.id).contratos[0];
    const nova = (ct.meses || []).filter((m) => m.key === "2099-03")[0] || null;
    return { tem: !!nova, valor: nova ? nova.valor : "", label: nova ? nova.label : "",
      total: C.somaDoContrato(ct), parcelas: ct.parcelas };
  }, cen);
  T("a parcela nova entra no contrato", juntou.tem, juntou);
  T("com o valor que a escola escreveu", /500/.test(juntou.valor), juntou);
  T("e com o nome do mês", juntou.label === "Março", juntou);
  T("o total do contrato é refeito",
    Math.round(juntou.total) === Math.round(cen.total + 500), { antes: cen.total, depois: juntou.total });

  // mês repetido corrige o valor, em vez de virar duas linhas
  const repetiu = await p.evaluate((c) => {
    const C = window.ISRCRM;
    C.addParcela(c.id, { key: "2099-03", valor: "600" }, 0);
    const ct = C.getPessoa(c.id).contratos[0];
    const linhas = (ct.meses || []).filter((m) => m.key === "2099-03");
    return { quantas: linhas.length, valor: linhas[0] ? linhas[0].valor : "" };
  }, cen);
  T("o mesmo mês não vira duas linhas", repetiu.quantas === 1, repetiu);
  T("e o valor é corrigido", /600/.test(repetiu.valor), repetiu);

  console.log("\n— tirar uma parcela do acordo —");
  const tirou = await p.evaluate((c) => {
    const C = window.ISRCRM;
    const antes = C.somaDoContrato(C.getPessoa(c.id).contratos[0]);
    C.cancelarParcela(c.id, c.primeira, 0);
    const ct = C.getPessoa(c.id).contratos[0];
    const m = (ct.meses || []).filter((x) => x.key === c.primeira)[0] || {};
    return { continua: !!m.key, cancelada: !!m.cancelada,
      antes, depois: C.somaDoContrato(ct), valor: m.valor };
  }, cen);
  T("a parcela continua no contrato, marcada como fora do acordo",
    tirou.continua && tirou.cancelada, tirou);
  T("e sai da soma",
    Math.round(tirou.depois) < Math.round(tirou.antes), tirou);

  const devolveu = await p.evaluate((c) => {
    const C = window.ISRCRM;
    C.addParcela(c.id, { key: c.primeira, valor: "123" }, 0);
    const ct = C.getPessoa(c.id).contratos[0];
    const m = (ct.meses || []).filter((x) => x.key === c.primeira)[0] || {};
    return { cancelada: !!m.cancelada, valor: m.valor };
  }, cen);
  T("e dá para devolvê-la ao contrato", devolveu.cancelada === false, devolveu);
  T("com o valor do acordo", /123/.test(devolveu.valor), devolveu);

  console.log("\n— o vencimento de cada parcela —");
  const venceu = await p.evaluate((c) => {
    const C = window.ISRCRM;
    C.setParcelaVencimento(c.id, c.primeira, "2099-07-20", 0);
    const ct = C.getPessoa(c.id).contratos[0];
    const m = (ct.meses || []).filter((x) => x.key === c.primeira)[0] || {};
    C.setParcelaVencimento(c.id, c.primeira, "", 0);
    const depois = (C.getPessoa(c.id).contratos[0].meses || [])
      .filter((x) => x.key === c.primeira)[0] || {};
    // deixa uma data posta, para conferir na tela adiante
    C.setParcelaVencimento(c.id, c.primeira, "2099-07-20", 0);
    return { venc: m.venc || "", limpou: !depois.venc };
  }, cen);
  T("a parcela ganha vencimento próprio", venceu.venc === "2099-07-20", venceu);
  T("e dá para voltar ao dia do contrato", venceu.limpou, venceu);

  console.log("\n— parcela paga não se mexe —");
  const travada = await p.evaluate((c) => {
    const C = window.ISRCRM;
    if (!c.paga) {
      // garante uma paga para a conferência
      const ct = C.getPessoa(c.id).contratos[0];
      const alvo = (ct.meses || []).filter((m) => !m.cancelada)[0];
      C.setParcelaPaga(c.id, alvo.key, true, 0);
      c.paga = alvo.key;
    }
    const antes = (C.getPessoa(c.id).contratos[0].meses || [])
      .filter((m) => m.key === c.paga)[0] || {};
    C.cancelarParcela(c.id, c.paga, 0);
    const depois = (C.getPessoa(c.id).contratos[0].meses || [])
      .filter((m) => m.key === c.paga)[0] || {};
    return { pagaAntes: !!antes.pago, cancelou: !!depois.cancelada };
  }, cen);
  T("a parcela paga existe para conferir", travada.pagaAntes, travada);
  T("e cancelá-la não funciona", travada.cancelou === false, travada);

  console.log("\n— o que foi combinado fica escrito —");
  const acordo = await p.evaluate((c) => {
    const C = window.ISRCRM;
    C.setAcordoDoContrato(c.id, "Janeiro adiado para fevereiro, sem juros.", 0, "Érika");
    const ct = C.getPessoa(c.id).contratos[0];
    const hist = (C.getPessoa(c.id).historico || [])
      .filter((h) => /Acordo registrado/.test(h.texto || "")).length;
    return { texto: (ct.acordo || {}).texto || "", por: (ct.acordo || {}).por || "",
      em: (ct.acordo || {}).em || "", hist };
  }, cen);
  T("o combinado fica gravado no contrato",
    /adiado para fevereiro/.test(acordo.texto), acordo);
  T("com quem escreveu", acordo.por === "Érika", acordo);
  T("e quando", !!acordo.em, acordo);
  T("e entra no histórico da pessoa", acordo.hist > 0, acordo);

  console.log("\n— e tudo isso pela tela —");
  await p.goto(P.endereco("ISR - Perfil v3.dc.html") + "?id=" + cen.id);
  await p.waitForTimeout(3000);
  // O contrato vive na seção Financeiro da ficha, que abre e fecha.
  const naAba = await p.evaluate(() => {
    const bt = [...document.querySelectorAll("button.pf-sec-cab")]
      .filter((x) => /^Financeiro/.test((x.textContent || "").trim()))[0];
    if (bt && bt.getAttribute("aria-expanded") !== "true") bt.click();
    return !!bt;
  });
  await p.waitForTimeout(1200);
  const abriu = await p.evaluate(() => {
    const bt = [...document.querySelectorAll("button")]
      .filter((x) => /^Ajustar( contrato)?$/.test((x.textContent || "").trim()))[0];
    if (bt) bt.click();
    return !!bt;
  });
  await p.waitForTimeout(1200);
  T("a ficha tem a aba Financeiro", naAba, { naAba });
  const painel = await p.evaluate(() => {
    const t = (document.querySelector("main") || document.body).innerText.replace(/\s+/g, " ");
    return { texto: t,
      datas: document.querySelectorAll('input[type=date]').length,
      mes: document.querySelectorAll('input[type=month]').length,
      area: [...document.querySelectorAll("textarea")]
        .filter((x) => /fevereiro|combinad/i.test(x.placeholder || "")).length,
      tirar: [...document.querySelectorAll("button")]
        .filter((x) => /^tirar$/.test((x.textContent || "").trim())).length };
  });
  T("o painel de ajustar o contrato abre", abriu, { abriu });
  T("há onde acrescentar uma parcela", painel.mes >= 1, painel);
  T("há vencimento por parcela", painel.datas >= 2, painel);
  T("há o botão de tirar uma parcela", painel.tirar >= 1, painel);
  T("e há onde escrever o combinado", painel.area >= 1, painel);
  // o campo de data volta vazio depois de salvar: sem o texto, a data
  // acordada ficaria só no título do campo, e no celular em lugar nenhum
  T("a data acordada fica à vista, fora do campo",
    /vence 20\/07/.test(painel.texto), painel.texto.slice(0, 600));
  T("a tela diz que a paga não se mexe", /paga/.test(painel.texto), painel.texto.slice(0, 400));

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 2));
  await b.close();
  fim();
})();

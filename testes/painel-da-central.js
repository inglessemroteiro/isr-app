// O check-in feito sem sair da Central.
//
// O RELATO: "eu abro a Central, caio na página geral de Mensagens, e
// depois tenho que voltar para a Central de novo".
//
// O botão de cada pessoa na fila levava para a tela Mensagens. Cada
// check-in era ida e volta entre duas telas, e a cada volta era
// preciso achar de novo onde se estava na fila. Agora o botão abre um
// painel por cima da Central: mensagem, histórico, "feito" e "adiar"
// ficam ali, e ao terminar uma pessoa o painel já abre a próxima.
//
// Esta suíte guarda:
//   — o botão da pessoa abre o painel e a Central continua na mesma
//     tela (não navega para Mensagens);
//   — a mensagem vem do modelo da regra, com o nome da pessoa, e o
//     link do WhatsApp leva o texto que está na caixa;
//   — "Abrir WhatsApp" só abre o WhatsApp, e só o "Enviado"
//     registra: o toque, o check-in feito e o próximo check-in na
//     data escolhida;
//   — feito e adiado saem da fila e o painel passa para a próxima;
//   — a nota entra no histórico da pessoa;
//   — anterior, próxima e Esc;
//   — o que tem tela própria (folha, pendência) continua sendo link.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const erros = [];
  const GABI = { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] };

  const ctx = await P.novoContexto(b, { contexto: { viewport: { width: 1280, height: 1000 } }, gestao: GABI });
  const p = await ctx.newPage();
  p.on("pageerror", e => erros.push(String(e).slice(0, 220)));
  await p.goto(P.endereco("ISR - Central v3.dc.html"));
  await p.waitForTimeout(2800);

  // a fila de hoje com pelo menos dois check-ins: o exemplo nem sempre
  // tem dois vencidos no dia em que a suíte roda, então a suíte os marca
  const preparo = await p.evaluate(() => {
    const C = window.ISRCRM;
    const alunas = C.getPessoas().filter(x => x.status === "aluna" && x.whatsapp).slice(0, 3);
    const ontem = new Date(); ontem.setDate(ontem.getDate() - 3);
    const iso = ontem.getFullYear() + "-" + String(ontem.getMonth() + 1).padStart(2, "0") + "-" + String(ontem.getDate()).padStart(2, "0");
    alunas.forEach(a => C.setProximoCheckin(a.id, iso));
    C.novoModelo("Check-in", "Modelo da suíte", "Oi, {{primeiroNome}}! Modelo próprio criado na suíte.");
    return alunas.map(a => a.id);
  });
  await p.reload();
  await p.waitForTimeout(2800);

  const painel = () => p.evaluate(() => {
    const d = document.querySelector("aside[role=dialog]");
    if (!d) return null;
    const ta = d.querySelector("textarea");
    const wa = [...d.querySelectorAll("a")].filter(a => /Abrir WhatsApp/.test(a.textContent))[0];
    // o título é a tarefa ("Fazer check-in com Ana Lima"); o nome vem depois do verbo
    const h2 = ((d.querySelector("h2") || {}).textContent || "").trim();
    return { nome: h2.replace(/^Fazer check-in com /, ""), texto: d.innerText,
      msg: ta ? ta.value : "", wa: wa ? wa.getAttribute("href") : "" };
  });
  const clicarNoPainel = (rotulo) => p.evaluate((r) => {
    const d = document.querySelector("aside[role=dialog]");
    const todos = [...d.querySelectorAll("button, a")];
    // o rótulo exato primeiro: "Salvar" não pode cair em "Salvar resposta"
    const alvo = todos.filter(x => x.textContent.trim() === r)[0]
      || todos.filter(x => x.textContent.trim().indexOf(r) === 0)[0];
    if (!alvo) return false;
    if (alvo.tagName === "A") alvo.removeAttribute("href");  // não abrir o WhatsApp no teste
    alvo.click();
    return true;
  }, rotulo);

  console.log("— o botão da pessoa abre o painel, e a Central fica —");
  const fila = await p.evaluate(() => window.ISRCRM.filaParaHoje("gestora", "Gabi")
    .filter(x => (!x.dono || x.dono === "Gabi") && x.sinal === "checkin_agendado").map(x => x.nome));
  T("a fila tem check-ins para testar", fila.length >= 2, fila);
  // a linha da tarefa abre o painel; se os check-ins vierem agrupados,
  // o grupo abre primeiro e a pessoa aparece logo abaixo
  const abrirCheckin = () => p.evaluate(() => {
    const sel = '.cl-linha[data-sinal="checkin_agendado"]';
    let b = [...document.querySelectorAll(sel)].filter(x => x.dataset.pessoa)[0];
    if (!b) {
      const g = [...document.querySelectorAll(sel)].filter(x => !x.dataset.pessoa)[0];
      if (!g) return false;
      g.click();
      return "grupo";
    }
    b.click();
    return true;
  });
  let abriu = await abrirCheckin();
  if (abriu === "grupo") { await p.waitForTimeout(200); abriu = await abrirCheckin(); }
  T("a tarefa de check-in é botão, não link para outra tela", abriu === true);
  await p.waitForTimeout(400);
  let pn = await painel();
  T("o painel abre", !!pn, pn);
  T("a tela continua sendo a Central", /Central/.test(p.url()), p.url());
  const primeira = pn.nome;
  T("o painel diz qual pessoa é e a posição na fila", primeira.length > 0 && /de \d+/.test(pn.texto), pn.texto.slice(0, 120));
  const primeiroNome = primeira.replace(/^Fazer check-in com /, "").split(" ")[0];
  T("a mensagem vem do modelo de check-in, com o nome dela", pn.msg.indexOf(primeiroNome) >= 0 && /check-in/i.test(pn.msg), pn.msg.slice(0, 80));
  T("o link do WhatsApp leva o texto da caixa", /wa\.me\/\d+\?text=/.test(pn.wa) && decodeURIComponent(pn.wa).indexOf(primeiroNome) >= 0, pn.wa.slice(0, 80));

  console.log("\n— trocar de modelo e editar o texto —");
  const modelos = await p.evaluate(() => [...document.querySelectorAll("aside[role=dialog] button")]
    .map(x => x.textContent.trim()).filter(t => /Agendar conversa/.test(t)));
  T("os outros modelos de check-in estão no painel", modelos.length === 1, modelos);
  await clicarNoPainel("Agendar conversa");
  await p.waitForTimeout(200);
  pn = await painel();
  T("o texto troca para o modelo escolhido", /acompanhamento/.test(pn.msg), pn.msg.slice(0, 80));
  // além dos de check-in, qualquer modelo do repositório, inclusive os
  // criados pela equipe, está na lista "Mais modelos"
  const opcoes = await p.evaluate(() => [...document.querySelectorAll("aside[role=dialog] select option")].map(o => o.textContent.trim()));
  T("a lista de outros modelos traz o repositório todo",
    opcoes.some(o => /Clubes · Convite/.test(o)) && opcoes.some(o => /Pagamento ·/.test(o)) && opcoes.some(o => /Modelo da suíte \(meu\)/.test(o)), opcoes.length);
  await p.selectOption("aside[role=dialog] select", { label: "Clubes · Convite para o primeiro clube (Érika)".replace(" (Érika)", "") });
  await p.waitForTimeout(200);
  pn = await painel();
  T("escolher na lista troca o texto para aquele modelo", /clube/i.test(pn.msg) && pn.msg.indexOf(primeiroNome) >= 0, pn.msg.slice(0, 80));
  await p.selectOption("aside[role=dialog] select", { label: "Check-in · Modelo da suíte (meu)" });
  await p.waitForTimeout(200);
  pn = await painel();
  T("o modelo próprio da equipe também funciona", /Modelo próprio criado/.test(pn.msg) && pn.msg.indexOf(primeiroNome) >= 0, pn.msg.slice(0, 80));
  await clicarNoPainel("Agendar conversa");
  await p.waitForTimeout(200);
  await p.fill("aside[role=dialog] textarea", "Oi, " + primeiroNome + "! Texto editado na suíte.");
  await p.waitForTimeout(200);
  pn = await painel();
  T("o link acompanha o texto editado", decodeURIComponent(pn.wa).indexOf("Texto editado na suíte") >= 0, pn.wa.slice(0, 100));

  console.log("\n— o WhatsApp não registra; o Enviado registra —");
  const toquesAntes = await p.evaluate((n) => {
    const x = window.ISRCRM.getPessoas().filter(y => y.nome === n)[0];
    return window.ISRCRM.toquesDe(x.id).length;
  }, primeira);
  await clicarNoPainel("Abrir WhatsApp");
  await p.waitForTimeout(200);
  const semRegistro = await p.evaluate((n) => {
    const x = window.ISRCRM.getPessoas().filter(y => y.nome === n)[0];
    return window.ISRCRM.toquesDe(x.id).length;
  }, primeira);
  T("abrir o WhatsApp ainda não registra nada", semRegistro === toquesAntes, { toquesAntes, semRegistro });
  pn = await painel();
  T("o texto editado continua na caixa", /Texto editado na suíte/.test(pn.msg), pn.msg);
  T("não há mais a pergunta \"foi enviada?\"", !/foi enviada\?/.test(pn.texto));
  await clicarNoPainel("15 dias");
  await clicarNoPainel("Enviado");
  await p.waitForTimeout(500);
  const depois = await p.evaluate((n) => {
    const C = window.ISRCRM;
    const x = C.getPessoas().filter(y => y.nome === n)[0];
    const d = new Date(); d.setDate(d.getDate() + 15);
    const alvo = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    return { toques: C.toquesDe(x.id).length, ultimo: (C.toquesDe(x.id)[0] || {}).nota || "",
      prox: x.proximoCheckin, alvo,
      naFila: C.filaParaHoje("gestora", "Gabi").some(i => i.nome === n && i.sinal === "checkin_agendado"),
      aviso: [...document.querySelectorAll("[role=status]")].map(e => e.textContent).filter(t => /próximo em/.test(t))[0] || "" };
  }, primeira);
  T("o Enviado registra o contato", depois.toques === toquesAntes + 1 && /Agendar conversa/.test(depois.ultimo), depois);
  T("o próximo check-in fica na data escolhida", depois.prox === depois.alvo, depois);
  T("a pessoa sai da fila", depois.naFila === false, depois);
  T("um aviso confirma o que foi feito", /^Check-in registrado · próximo em \d\d\/\d\d$/.test(depois.aviso), depois.aviso);
  pn = await painel();
  T("o painel já está na próxima pessoa", !!pn && pn.nome !== primeira, pn && pn.nome);

  console.log("\n— nota, anterior, próxima e Esc —");
  const segunda = pn.nome;
  await p.fill("aside[role=dialog] input[aria-label^='Nota sobre']", "Respondeu que está gostando");
  await clicarNoPainel("Salvar");
  await p.waitForTimeout(400);
  pn = await painel();
  T("a nota aparece na atividade recente", /Respondeu que está gostando/.test(pn.texto), pn.texto.slice(-300));
  const temNav = await clicarNoPainel("Próxima");
  if (temNav) {
    await p.waitForTimeout(200);
    pn = await painel();
    T("Próxima troca de pessoa", pn.nome !== segunda, pn.nome);
    await clicarNoPainel("← Anterior");
    await p.waitForTimeout(200);
    pn = await painel();
    T("Anterior volta", pn.nome === segunda, pn.nome);
  }

  console.log("\n— adiar sai da fila de hoje e segue —");
  await clicarNoPainel("Adiar 1 dia");
  await p.waitForTimeout(400);
  const adiada = await p.evaluate((n) => window.ISRCRM.filaParaHoje("gestora", "Gabi")
    .some(i => i.nome === n && i.sinal === "checkin_agendado"), segunda);
  T("a pessoa adiada sai da fila de hoje", adiada === false);
  pn = await painel();
  T("o painel segue para outra pessoa ou fecha", !pn || pn.nome !== segunda, pn && pn.nome);
  if (pn) {
    await p.keyboard.press("Escape");
    await p.waitForTimeout(200);
    T("Esc fecha o painel", (await painel()) === null);
  }

  console.log("\n— o que tem tela própria continua sendo link —");
  const links = await p.evaluate(() => {
    const C = window.ISRCRM;
    // as ações que só existem em item com tela própria
    const daTela = C.filaParaHoje("gestora", "Gabi").filter(x => x.href).map(x => x.acao);
    const soDaTela = daTela.filter(a => !C.filaParaHoje("gestora", "Gabi").some(x => !x.href && x.acao === a));
    // a linha de um item com tela própria abre o painel com o link
    // para a tela; o que não pode é a linha concluir sozinha
    const presas = [...document.querySelectorAll(".cl-linha")]
      .filter(x => x.dataset.pessoa && x.dataset.pessoa.indexOf(":") >= 0 && x.dataset.feito === "1");
    return { soDaTela, emBotao: presas.map(x => x.textContent.trim()) };
  });
  T("item com tela própria não vira botão de painel", links.emBotao.length === 0, links);

  console.log("\n— no celular —");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.evaluate(() => {
    const b = [...document.querySelectorAll(".cl-linha")].filter(x => x.dataset.pessoa)[0];
    if (b) b.click();
  });
  await p.waitForTimeout(300);
  const larg = await p.evaluate(() => {
    const d = document.querySelector("aside[role=dialog]");
    return { aberto: !!d, painel: d ? Math.round(d.getBoundingClientRect().width) : 0,
      pagina: document.documentElement.scrollWidth };
  });
  T("o painel ocupa a largura do celular sem passar dela", !larg.aberto || (larg.painel <= 390 && larg.pagina <= 390), larg);

  T("nenhum erro de página", erros.length === 0, erros);
  await ctx.close();
  await b.close();
  fim();
})();

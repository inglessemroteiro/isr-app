// O painel do check-in diz quem ela é antes da mensagem.
//
// O PEDIDO: incorporar ao painel do check-in o que o "member card" de
// outra escola tinha de melhor. Quatro coisas:
//   — etiquetas ao lado do nome: turma e há quanto tempo é aluna (sem
//     o óbvio "aluna" e sem repetir o check-in, que está embaixo do nome);
//   — "Alertas": no máximo três, em formato de status (texto de produto),
//     sem repetir o motivo da fila nem a frequência;
//   — a frequência numa linha, com as últimas aulas;
//   — as respostas do check-in, fechadas até pedir: a avaliação de 1
//     a 5 (a mesma do perfil), o que falta e o próximo passo.
// E, depois do pedido "tem muita informação", o quadro de resumo saiu.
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

  // uma aluna com check-in atrasado 3 dias e uma falta na semana passada
  const prep = await p.evaluate(() => {
    const C = window.ISRCRM;
    const isoDe = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const dia = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return isoDe(d); };
    const comTurma = C.recipients().filter(r => r.turma && r.telefone);
    const a = C.getPessoas().filter(x => x.status === "aluna" && comTurma.some(r => r.id === x.id))[0];
    if (!a) return null;
    const turma = comTurma.filter(r => r.id === a.id)[0].turma;
    C.setProximoCheckin(a.id, dia(-3));
    const ch = C.getChamada(turma, dia(-6));
    const pres = Object.assign({}, (ch && ch.presencas) || {}, { [a.id]: "falta" });
    C.salvarChamada(turma, dia(-6), pres, "Gabi", (ch && ch.tarefas) || {});
    return { id: a.id, nome: a.nome, turma };
  });
  T("a suíte achou uma aluna com turma", !!prep, prep);
  await p.reload();
  await p.waitForTimeout(2800);

  // abre o painel direto na aluna preparada
  const abrir = () => p.evaluate((nome) => {
    const sel = '.cl-linha[data-sinal="checkin_agendado"]';
    const btn = [...document.querySelectorAll(sel)].filter(x => x.dataset.pessoa && x.textContent.indexOf(nome) >= 0)[0];
    if (btn) { btn.click(); return true; }
    // check-ins agrupados: abre o grupo e tenta de novo
    const g = [...document.querySelectorAll(sel)].filter(x => !x.dataset.pessoa && x.getAttribute("aria-expanded") === "false")[0];
    if (g) { g.click(); return "grupo"; }
    return false;
  }, prep.nome);
  let abriu = await abrir();
  if (abriu === "grupo") { await p.waitForTimeout(200); abriu = await abrir(); }
  T("o check-in dela abre o painel", abriu);
  await p.waitForTimeout(400);
  const ler = () => p.evaluate(() => {
    const d = document.querySelector("aside[role=dialog]");
    const txt = (sel) => { const e = d.querySelector(sel); return e ? e.innerText : ""; };
    return { nome: (d.querySelector("h2") || {}).textContent || "",
      etiquetas: [...d.querySelectorAll(".isr-etiqueta-painel")].map(e => e.textContent.trim()),
      motivos: txt(".isr-painel-motivos"), todo: d.innerText,
      nMotivos: d.querySelectorAll(".isr-painel-motivos [aria-hidden]").length, freq: txt(".isr-painel-frequencia"), resp: txt(".isr-painel-respostas"),
      aviso: [...document.querySelectorAll("[role=status]")].map(e => e.textContent).join(" ") };
  });
  let pn = await ler();
  T("é a aluna preparada", pn.nome.indexOf(prep.nome) >= 0, pn.nome);

  console.log("— etiquetas —");
  T("a turma aparece ao lado do nome", pn.etiquetas.indexOf(prep.turma) >= 0, pn.etiquetas);
  T("desde quando é aluna", pn.etiquetas.some(e => /^Aluna desde (jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\/\d{4}$/.test(e)), pn.etiquetas);
  T("sem o óbvio e sem repetir o check-in", pn.etiquetas.indexOf("aluna") < 0 && pn.etiquetas.indexOf("Aluna") < 0 && !pn.etiquetas.some(e => /check-in/.test(e)), pn.etiquetas);
  T("o quadro de resumo saiu", !/último contato/.test(pn.todo) && !/responsável/.test(pn.todo));

  console.log("\n— alertas —");
  T("o título é Alertas", /^Alertas/.test(pn.motivos), pn.motivos);
  T("não repete o motivo da fila", !/Check-in agendado/.test(pn.motivos), pn.motivos);
  T("no máximo três frases", pn.nMotivos <= 3, pn.nMotivos);
  T("alertas curtos, sem frase explicativa", !/cadência|aproveite|Ninguém|é hora/.test(pn.motivos)
    && pn.motivos.split("\n").slice(1).every(l => l.length <= 40), pn.motivos);

  console.log("\n— frequência —");
  const esperado = await p.evaluate((id) => {
    const l = window.ISRCRM.presencasDe(id).filter(x => ["presente", "atraso", "falta"].indexOf(x.estado) >= 0);
    const pr = l.filter(x => x.estado !== "falta").length;
    return { pct: Math.round(pr / l.length * 100) + "%", faltas: l.length - pr, de: pr + " de " + l.length + " aulas" };
  }, prep.id);
  T("a frequência numa linha, batendo com as chamadas", pn.freq.indexOf(esperado.pct + " de presença") >= 0 && /Última aula: /.test(pn.freq)
    && pn.freq.indexOf(esperado.faltas + (esperado.faltas === 1 ? " falta" : " faltas")) >= 0, { esperado, freq: pn.freq });
  T("a falta da semana passada aparece nas últimas aulas", /\bF\b/.test(pn.freq), pn.freq);
  const titulos = await p.evaluate(() => [...document.querySelectorAll(".isr-painel-frequencia [title]")].map(e => e.getAttribute("title")));
  T("cada aula diz a data e o que foi", titulos.some(t => /^\d\d\/\d\d · falta/.test(t)), titulos);

  console.log("\n— respostas do check-in —");
  T("começam fechadas", !/Salvar resposta/.test(pn.resp), pn.resp);
  await p.evaluate(() => [...document.querySelectorAll(".isr-painel-respostas button")].filter(b => /Registrar resposta/.test(b.textContent))[0].click());
  await p.waitForTimeout(200);
  await p.evaluate(() => [...document.querySelectorAll(".isr-painel-respostas button")].filter(b => /^Salvar resposta$/.test(b.textContent.trim()))[0].click());
  await p.waitForTimeout(300);
  pn = await ler();
  T("salvar sem nada pede uma resposta", /Preencha ao menos um campo/.test(pn.aviso), pn.aviso);
  const opcoes = await p.evaluate(() => [...document.querySelectorAll(".isr-painel-respostas [role=radio]")].map(b => b.textContent.trim()));
  T("a nota é a escala de 1 a 5 do perfil", opcoes.length === 5 && /^4 · Progresso consistente$/.test(opcoes[3]), opcoes);
  await p.evaluate(() => [...document.querySelectorAll(".isr-painel-respostas [role=radio]")][3].click());
  await p.fill(".isr-painel-respostas label:nth-of-type(1) input", "mais conversação");
  await p.fill(".isr-painel-respostas label:nth-of-type(2) input", "entrar no clube");
  const marcado = await p.evaluate(() => [...document.querySelectorAll(".isr-painel-respostas [role=radio]")][3].getAttribute("aria-checked"));
  T("a nota escolhida fica marcada", marcado === "true", marcado);
  await p.evaluate(() => [...document.querySelectorAll(".isr-painel-respostas button")].filter(b => /^Salvar resposta$/.test(b.textContent.trim()))[0].click());
  await p.waitForTimeout(400);
  const salvo = await p.evaluate((id) => {
    const C = window.ISRCRM, u = C.ultimoPulso(id) || {};
    return { nota: u.nota, com: u.comentario, hist: (C.getPessoa(id).historico || []).map(h => h.texto).slice(-3) };
  }, prep.id);
  T("vira a avaliação dela, com o que falta e o próximo passo", salvo.nota === 4
    && salvo.com === "falta: mais conversação · próximo passo: entrar no clube", salvo);
  pn = await ler();
  T("o painel mostra a última avaliação", /Última autoavaliação: 4\/5 · Progresso consistente/.test(pn.resp), pn.resp);
  T("os campos voltam vazios", await p.evaluate(() => [...document.querySelectorAll(".isr-painel-respostas input")].every(i => i.value === "")));
  T("um aviso confirma", /Resposta registrada/.test(pn.aviso), pn.aviso);
  const sem = await p.evaluate(() => {
    const d = document.querySelector("aside[role=dialog]");
    return d.innerText.indexOf("Avaliação de progresso: 4/5") >= 0;
  });
  T("e aparece na atividade recente", sem);

  T("nenhum erro de página", erros.length === 0, erros);
  await b.close();
  fim();
})();

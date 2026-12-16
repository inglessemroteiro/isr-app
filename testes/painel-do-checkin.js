// O painel do check-in diz quem ela é antes da mensagem.
//
// O PEDIDO: incorporar ao painel do check-in o que o "member card" de
// outra escola tinha de melhor. Quatro coisas:
//   — etiquetas ao lado do nome: situação, turma, há quanto tempo é
//     aluna e se o check-in está em dia;
//   — por que ela está na fila: os sinais que a Central já calcula,
//     com o detalhe de cada um (só a equipe vê);
//   — a frequência nas aulas: presenças, faltas, última presença e as
//     últimas aulas, sem precisar abrir o perfil;
//   — as respostas do check-in: a avaliação de 1 a 5 (a mesma do
//     perfil), o que está faltando e o próximo passo combinado.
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
  const abriu = await p.evaluate((nome) => {
    const linha = [...document.querySelectorAll("main a, main span")].filter(x => x.textContent.trim() === nome)[0];
    let el = linha;
    while (el && !(el.querySelector && [...el.querySelectorAll("button")].some(b => b.textContent.trim() === "Fazer check-in"))) el = el.parentElement;
    const btn = el && [...el.querySelectorAll("button")].filter(b => b.textContent.trim() === "Fazer check-in")[0];
    if (!btn) return false;
    btn.click();
    return true;
  }, prep.nome);
  T("o check-in dela abre o painel", abriu);
  await p.waitForTimeout(400);
  const ler = () => p.evaluate(() => {
    const d = document.querySelector("aside[role=dialog]");
    const txt = (sel) => { const e = d.querySelector(sel); return e ? e.innerText : ""; };
    return { nome: (d.querySelector("h2") || {}).textContent || "",
      etiquetas: [...d.querySelectorAll(".isr-etiqueta-painel")].map(e => e.textContent.trim()),
      motivos: txt(".isr-painel-motivos"), freq: txt(".isr-painel-frequencia"), resp: txt(".isr-painel-respostas"),
      aviso: [...document.querySelectorAll("[role=status]")].map(e => e.textContent).join(" ") };
  });
  let pn = await ler();
  T("é a aluna preparada", pn.nome === prep.nome, pn.nome);

  console.log("— etiquetas —");
  T("a turma aparece ao lado do nome", pn.etiquetas.indexOf(prep.turma) >= 0, pn.etiquetas);
  T("o check-in atrasado aparece com os dias", pn.etiquetas.indexOf("check-in atrasado 3 dias") >= 0, pn.etiquetas);
  T("há quanto tempo é aluna", pn.etiquetas.some(e => /^aluna há \d+ dias?$/.test(e)), pn.etiquetas);

  console.log("\n— por que ela está na fila —");
  T("o painel diz que é só para a equipe", /só a equipe vê/.test(pn.motivos), pn.motivos);
  T("o sinal do check-in está entre os motivos", /Check-in agendado/.test(pn.motivos), pn.motivos);

  console.log("\n— frequência —");
  const esperado = await p.evaluate((id) => {
    const l = window.ISRCRM.presencasDe(id).filter(x => ["presente", "atraso", "falta"].indexOf(x.estado) >= 0);
    const pr = l.filter(x => x.estado !== "falta").length;
    return { pct: Math.round(pr / l.length * 100) + "%", faltas: l.length - pr, de: pr + " de " + l.length + " aulas" };
  }, prep.id);
  T("a frequência bate com as chamadas", pn.freq.indexOf(esperado.pct) >= 0 && pn.freq.indexOf(esperado.de) >= 0, { esperado, freq: pn.freq });
  T("a falta da semana passada aparece nas últimas aulas", /últimas aulas[\s\S]*F/.test(pn.freq), pn.freq);
  const titulos = await p.evaluate(() => [...document.querySelectorAll(".isr-painel-frequencia [title]")].map(e => e.getAttribute("title")));
  T("cada aula diz a data e o que foi", titulos.some(t => /^\d\d\/\d\d · falta/.test(t)), titulos);

  console.log("\n— respostas do check-in —");
  await p.evaluate(() => [...document.querySelectorAll(".isr-painel-respostas button")].filter(b => /^Salvar respostas$/.test(b.textContent.trim()))[0].click());
  await p.waitForTimeout(300);
  pn = await ler();
  T("salvar sem nada pede uma resposta", /Escolha a nota/.test(pn.aviso), pn.aviso);
  const opcoes = await p.evaluate(() => [...document.querySelectorAll(".isr-painel-respostas [role=radio]")].map(b => b.textContent.trim()));
  T("a nota é a escala de 1 a 5 do perfil", opcoes.length === 5 && /^4 · Progresso consistente$/.test(opcoes[3]), opcoes);
  await p.evaluate(() => [...document.querySelectorAll(".isr-painel-respostas [role=radio]")][3].click());
  await p.fill(".isr-painel-respostas label:nth-of-type(1) input", "mais conversação");
  await p.fill(".isr-painel-respostas label:nth-of-type(2) input", "entrar no clube");
  const marcado = await p.evaluate(() => [...document.querySelectorAll(".isr-painel-respostas [role=radio]")][3].getAttribute("aria-checked"));
  T("a nota escolhida fica marcada", marcado === "true", marcado);
  await p.evaluate(() => [...document.querySelectorAll(".isr-painel-respostas button")].filter(b => /^Salvar respostas$/.test(b.textContent.trim()))[0].click());
  await p.waitForTimeout(400);
  const salvo = await p.evaluate((id) => {
    const C = window.ISRCRM, u = C.ultimoPulso(id) || {};
    return { nota: u.nota, com: u.comentario, hist: (C.getPessoa(id).historico || []).map(h => h.texto).slice(-3) };
  }, prep.id);
  T("vira a avaliação dela, com o que falta e o próximo passo", salvo.nota === 4
    && salvo.com === "falta: mais conversação · próximo passo: entrar no clube", salvo);
  pn = await ler();
  T("o painel mostra a última avaliação", /Última avaliação: 4\/5 · Progresso consistente/.test(pn.resp), pn.resp);
  T("os campos voltam vazios", await p.evaluate(() => [...document.querySelectorAll(".isr-painel-respostas input")].every(i => i.value === "")));
  T("um aviso confirma", /Respostas de .* salvas/.test(pn.aviso), pn.aviso);
  const sem = await p.evaluate(() => {
    const d = document.querySelector("aside[role=dialog]");
    return d.innerText.indexOf("Avaliação de progresso: 4/5") >= 0;
  });
  T("e aparece nos últimos registros", sem);

  T("nenhum erro de página", erros.length === 0, erros);
  await b.close();
  fim();
})();

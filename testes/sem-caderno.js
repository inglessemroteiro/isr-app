// A escola não tem caderno (dez/2026).
//
// O caderno digital — a aula "liberada" em que a aluna escrevia as
// respostas no app — saiu por decisão da Gabi. Esta suíte guarda que
// ele não volta por nenhuma porta:
//   — no plano da turma não há Começar aula, nem Encerrar, mesmo com
//     um registro antigo de aula aberta;
//   — o roteiro não pede mais a pergunta "para o caderno da aluna";
//   — no app da aluna, o endereço #notebook cai no início.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const ctx = await P.novoContexto(b, {
    contexto: { viewport: { width: 1280, height: 1200 } },
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] }
  });
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", e => erros.push(String(e).slice(0, 220)));

  await p.goto(P.endereco("ISR - Turmas v3.dc.html"));
  await p.waitForTimeout(2500);
  const alvo = await p.evaluate(() => {
    const C = window.ISRCRM;
    const hoje = new Date().toISOString().slice(0, 10);
    let comHoje = null, semHoje = null;
    C.turmasLista().forEach(u => {
      const m = C.datasDasSessoes ? C.datasDasSessoes(u.id) : {};
      Object.keys(m).forEach(n => {
        if (!m[n]) return;
        if (m[n].data === hoje && !comHoje)
          comHoje = { id: u.id, n: Number(n), label: u.nivel + " · " + u.turma };
        if (m[n].data > hoje && !semHoje) semHoje = { id: u.id, n: Number(n) };
      });
    });
    return { comHoje, semHoje, hoje };
  });
  T("há uma turma com sessão hoje para abrir", !!alvo.comHoje, alvo);
  if (!alvo.comHoje) { await b.close(); return fim(); }

  await p.goto(P.endereco("ISR - Turma v3.dc.html") + "?id=" + alvo.comHoje.id + "&sub=plano&sessao=" + alvo.comHoje.n);
  await p.waitForTimeout(3000);

  const botoes = () => p.evaluate(() => [...document.querySelectorAll("main button")]
    .map(x => x.textContent.trim())
    .filter(t => /Começar aula|Encerrar aula|Fazer chamada|Ajustar/i.test(t)));
  const texto = () => p.evaluate(() => (document.querySelector("main") || document.body)
    .innerText.replace(/\s+/g, " "));

  console.log("— o plano da turma —");
  let bts = await botoes();
  T("não há Começar aula no plano", !bts.some(t => /Começar aula/.test(t)), bts);
  T("o de fazer a chamada continua", bts.some(t => /Fazer chamada/.test(t)), bts);
  T("sem tirar o Ajustar de lugar", bts.some(t => /Ajustar/.test(t)), bts);
  // um registro antigo de aula aberta não traz o caderno de volta
  await p.evaluate((a) => window.ISRCRM.iniciarAula(a.label, a.hoje, "Gabi", a.n),
    { label: alvo.comHoje.label, hoje: alvo.hoje, n: alvo.comHoje.n });
  await p.reload();
  await p.waitForTimeout(3000);
  bts = await botoes();
  T("nem Encerrar aula, com aula aberta no registro", !bts.some(t => /Encerrar aula/.test(t)), bts);
  const t = await texto();
  T("a tela não fala de caderno aberto", !/caderno (está )?aberto|Caderno aberto/i.test(t),
    (t.match(/.{0,30}aderno.{0,60}/) || [""])[0]);
  // o roteiro em edição não pede pergunta para o caderno
  await p.evaluate(() => {
    const bt = [...document.querySelectorAll("main button")].filter(x => /^Ajustar/.test(x.textContent.trim()))[0];
    if (bt) bt.click();
  });
  await p.waitForTimeout(1200);
  const t2 = await texto();
  T("o roteiro não pede pergunta para o caderno", !/caderno da aluna|responde no caderno|perguntas? no caderno/i.test(t2),
    (t2.match(/.{0,30}caderno.{0,60}/i) || [""])[0]);

  console.log("\n— o app da aluna —");
  const id = await p.evaluate((l) => (window.ISRCRM.alunasDaTurma(l)[0] || {}).id || "", alvo.comHoje.label);
  await p.goto(P.endereco("ISR - Aluna v4.dc.html") + "?id=" + encodeURIComponent(id) + "#notebook");
  await p.waitForTimeout(3000);
  const t3 = await texto();
  T("#notebook não abre caderno nenhum", !/Meu caderno|My Notebook/.test(t3), t3.slice(0, 160));

  T("nenhum erro de página", erros.length === 0, erros);
  await b.close();
  fim();
})();

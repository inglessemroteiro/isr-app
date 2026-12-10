// A sessão que já aconteceu não volta como aula futura.
//
// O QUE A ESCOLA VIU NA TELA DE UMA ALUNA
//
// A turma deu a Sessão 3 em 9 de novembro, e a chamada registrou isso.
// Na lista de aulas da aluna apareciam, ao mesmo tempo:
//
//   Sessão 3 · 09/11 · sem gravação
//   Sessão 1 · 14/12 · ainda vai acontecer
//   Sessão 2 · 21/12 · ainda vai acontecer
//   Sessão 3 · 28/12 · ainda vai acontecer
//
// Duas coisas erradas de uma vez. As sessões 1 e 2 foram dadas antes
// de novembro, em chamadas que ninguém numerou, e a projeção as
// empurrava para as próximas segundas — a aluna via que ainda ia ter
// a aula que já teve. E a sessão 3 aparecia duas vezes, porque a
// guarda contra repetição era só pelo par turma e data, e o rótulo da
// turma da chamada antiga nem sempre bate com o da turma de agora.
//
// O plano corre em ordem: sessão numerada abaixo da maior já dada
// aconteceu, mesmo que ninguém tenha escrito o número dela.
//
// O QUE ESTA SUÍTE GUARDA
//
//   — sessão abaixo da maior já dada não é projetada para a frente;
//   — a maior já dada continua no lugar dela, com a data da chamada;
//   — as seguintes continuam sendo projetadas, em ordem;
//   — na tela da aluna, nenhuma sessão aparece duas vezes.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const ctx = await P.novoContexto(b, {
    contexto: { viewport: { width: 1280, height: 1200 } }
  });
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(P.endereco("ISR - Aluna v4.dc.html"));
  await p.waitForTimeout(2600);

  console.log("— a projeção não anda para trás —");
  const r = await p.evaluate(() => {
    const C = window.ISRCRM;
    const t = (C.turmasLista() || [])
      .filter((x) => (C.planoSessoes(x.id) || []).length >= 8)[0];
    if (!t) return { erro: "sem turma com plano na semente" };
    const label = t.nivel + " · " + t.turma;
    const a = C.getPessoas().filter((x) => x.status === "aluna" && x.turma === label)[0];
    if (!a) return { erro: "sem aluna nesta turma" };
    localStorage.setItem("isr_aluna_id", a.id);
    const pres = {}; pres[a.id] = "presente";
    // a turma deu a sessão 3, e só ela está numerada
    C.salvarChamada(label, "2026-11-09", pres, "Carla", {},
      { topico: "The Story Behind the Dish", sessao: 3 });
    const d = C.datasDasSessoes(t.id, { encaixarPorOrdem: true });
    const hoje = new Date().toISOString().slice(0, 10);
    return { label: label, aluna: a.nome,
      tem1: !!d[1], tem2: !!d[2],
      tres: d[3] ? d[3].data : "", tresDada: !!(d[3] && d[3].dada),
      quatro: d[4] ? d[4].data : "",
      futuras: Object.keys(d).filter((n) => !d[n].dada)
        .map((n) => parseInt(n, 10)).sort((x, y) => x - y),
      todasFuturasDepoisDeHoje: Object.keys(d).filter((n) => !d[n].dada)
        .every((n) => d[n].data >= hoje) };
  });
  T("a semente serve", !r.erro, r.erro || "");
  T("a sessão 1 não é projetada para o futuro", r.tem1 === false, r);
  T("a sessão 2 também não", r.tem2 === false, r);
  T("a sessão 3 fica na data em que foi dada",
    r.tres === "2026-11-09" && r.tresDada === true, r);
  T("a sessão 4 continua sendo projetada", !!r.quatro, r);
  T("as projetadas começam na 4, e seguem em ordem",
    r.futuras.length > 0 && r.futuras[0] === 4
    && r.futuras.every((n, i) => i === 0 || n > r.futuras[i - 1]), r.futuras);
  T("e todas caem no futuro", r.todasFuturasDepoisDeHoje === true, r);

  console.log("\n— na tela da aluna, nada aparece duas vezes —");
  await p.reload();
  await p.waitForTimeout(3000);
  await p.evaluate(() => {
    const e = [...document.querySelectorAll("*")]
      .filter((x) => x.children.length === 0
        && x.textContent.trim() === "Gravações das Aulas")[0];
    if (e) e.click();
  });
  await p.waitForTimeout(1600);
  const naTela = await p.evaluate(() => {
    const main = document.querySelector("main") || document.body;
    const titulos = [...main.querySelectorAll("div")]
      .filter((d) => d.children.length <= 1 && /^Sess(ã|a)o \d+/.test(d.textContent.trim()))
      .map((d) => (d.textContent.trim().match(/^Sess(?:ã|a)o (\d+)/) || [])[1])
      .filter(Boolean);
    return { numeros: titulos, texto: main.innerText.replace(/\s+/g, " ").slice(0, 300) };
  });
  const repetidos = naTela.numeros.filter((n, i) => naTela.numeros.indexOf(n) !== i);
  T("a lista mostra sessões", naTela.numeros.length > 0, naTela.numeros);
  T("e nenhuma delas aparece duas vezes",
    repetidos.length === 0, { repetidos: repetidos, todos: naTela.numeros });

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 2));
  await b.close();
  fim();
})();

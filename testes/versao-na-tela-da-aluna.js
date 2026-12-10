// A aluna também vê qual versão está rodando.
//
// POR QUE ISTO EXISTE
//
// A escola publicou uma tela nova e perguntou por que a aluna
// continuava vendo a antiga. A resposta podia ser uma de três: a
// publicação não tinha terminado, o navegador estava servindo uma
// cópia guardada, ou a aluna estava num endereço antigo. Não havia
// como distinguir, porque a tela da aluna não dizia em que versão
// estava — a tela da equipe diz esse número desde sempre.
//
// Sem esse número, a escola não consegue responder "ela já está na
// versão nova?", e quem conserta fica adivinhando.
//
// O QUE ESTA SUÍTE GUARDA
//
//   — o número aparece na coluna lateral, no computador;
//   — e na tela Conta, que é por onde se chega a ele no telefone, onde
//     coluna lateral não existe;
//   — é o número publicado de verdade, o mesmo do arquivo da versão, e
//     não um texto escrito à mão que envelhece sozinho.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const ctx = await P.novoContexto(b, {
    contexto: { viewport: { width: 1280, height: 1000 } }
  });
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(P.endereco("ISR - Aluna v4.dc.html"));
  await p.waitForTimeout(2500);
  await p.evaluate(() => {
    const C = window.ISRCRM;
    const a = C.getPessoas().filter((x) => x.status === "aluna" && x.turma)[0];
    localStorage.setItem("isr_aluna_id", a.id);
  });
  await p.reload();
  await p.waitForTimeout(3000);

  const publicada = await p.evaluate(() =>
    (window.ISR_VERSAO && window.ISR_VERSAO.numero) || "");
  T("o arquivo da versão está carregado na tela da aluna", !!publicada, publicada);

  const naColuna = await p.evaluate(() => {
    const aside = document.querySelector("aside");
    return aside ? aside.innerText : "";
  });
  T("a coluna lateral mostra a versão",
    naColuna.indexOf("v" + publicada) >= 0, naColuna.slice(-120));

  await p.evaluate(() => {
    const e = [...document.querySelectorAll("*")]
      .filter((x) => x.children.length === 0 && x.textContent.trim() === "Conta")[0];
    if (e) e.click();
  });
  await p.waitForTimeout(1400);
  const naConta = await p.evaluate(() =>
    (document.querySelector("main") || document.body).innerText);
  T("a tela Conta mostra a versão",
    naConta.indexOf("v" + publicada) >= 0, naConta.slice(-200));

  // no telefone não há coluna: a Conta é o único caminho
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(900);
  const noCelular = await p.evaluate(() =>
    (document.querySelector("main") || document.body).innerText);
  T("no telefone a versão continua alcançável",
    noCelular.indexOf("v" + publicada) >= 0, noCelular.slice(-200));

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 2));
  await b.close();
  fim();
})();

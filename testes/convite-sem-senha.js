// A porta da aluna não pede senha para quem chega pela primeira vez.
//
// O QUE A ESCOLA RELATOU
//
// Perguntada sobre o que impede de usar o portal, a maior parte das
// alunas respondeu "a senha". O portal entra por link no e-mail e não
// exige senha nenhuma — então a crença vinha de outro lugar.
//
// Vinha daqui: o HTML da porta carregava uma tela de "Escolha uma
// senha para entrar no seu app", com campo de oito caracteres, que
// nenhum caminho chamava mais. Código morto de uma versão anterior,
// em que o convite de fato mandava inventar senha. Enquanto ela
// existisse no documento, bastava uma linha chamando mostrar(
// "telaConvite") para a primeira coisa que uma aluna nova visse ser
// um pedido de senha.
//
// É a mesma regra que o projeto já aplicou à caixa de reportar erro:
// controle escondido no DOM ainda é controle.
//
// O QUE ESTA SUÍTE GUARDA
//
//   — a porta abre no caminho sem senha, e não em outro;
//   — o campo de criar senha não existe mais no documento;
//   — quem chega com um convite vê um toque para entrar, e nada
//     além disso;
//   — quem tem senha continua podendo usá-la, porque tirar isso de
//     quem já tem seria trocar um problema por outro.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const ctx = await P.novoContexto(b, { contexto: { viewport: { width: 520, height: 900 } } });
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 220)));

  await p.goto(P.endereco("aluna.html"));
  await p.waitForTimeout(2500);

  const visiveis = () => p.evaluate(() => [...document.querySelectorAll(".tela")]
    .filter((t) => getComputedStyle(t).display !== "none").map((t) => t.id));

  // ── a porta abre sem senha ──
  const abertas = await visiveis();
  T("uma tela aberta por vez", abertas.length === 1, abertas);
  T("a porta abre no caminho do link, sem senha",
    abertas[0] === "telaLink" || abertas[0] === "telaCarregando" || abertas[0] === "telaEmail", abertas);

  // Sem banco central, a porta cai na tela de reserva e não chega ao
  // ramo do convite. O que dá para conferir aqui é que nenhuma das
  // telas de abertura pede senha, e a ligação do convite se confere
  // na fonte, logo abaixo.
  const texto = await p.evaluate(() => (document.querySelector(".card") || document.body).innerText);
  T("a primeira tela pede e-mail e não senha",
    /e-mail/i.test(texto) && !/senha/i.test(texto), texto.slice(0, 180));

  // ── a tela de criar senha não existe mais ──
  const resto = await p.evaluate(() => ({
    telaConvite: !!document.getElementById("telaConvite"),
    campo: !!document.getElementById("conviteSenha"),
    botao: !!document.getElementById("btConvite"),
    funcao: typeof window.aceitarConvite,
    semSenha: typeof window.aceitarConviteSemSenha,
    // a troca da senha PROVISÓRIA (telaTrocar) fica de fora: só
    // chega a ela quem entrou com a senha que a escola mandou
    novaSenha: [...document.querySelectorAll('input[autocomplete="new-password"]')]
      .filter((x) => !x.closest("#telaTrocar")).length
  }));
  T("a tela de criar senha no convite não existe", resto.telaConvite === false, resto);
  T("o campo de criar senha não existe", resto.campo === false, resto);
  T("o botão de criar senha não existe", resto.botao === false, resto);
  T("a função que pedia senha no convite não existe", resto.funcao === "undefined", resto);
  T("a função que entra sem senha continua existindo", resto.semSenha === "function", resto);
  // sobra um só: o da redefinição, para quem PEDIU trocar a senha
  T("resta um único campo de senha nova, o da redefinição", resto.novaSenha === 1, resto);

  // ── o convite leva a um toque, e não a um formulário ──
  const txtAbrir = await p.evaluate(() =>
    (document.querySelector("#telaAbrir") || document.body).innerText);
  T("a tela do convite não pede senha", !/senha/i.test(txtAbrir), txtAbrir);
  const camposConvite = await p.evaluate(() => [...document.querySelectorAll("#telaAbrir input")].length);
  T("não há campo para preencher no convite", camposConvite === 0, { camposConvite });

  // A ligação do convite depende do banco central, que não existe
  // nesta máquina. Confere-se na fonte, que é o que resta.
  const fonte = await p.evaluate(() => fetch("aluna.html").then(r => r.text()));
  T("o convite chama o caminho sem senha",
    fonte.indexOf("aceitarConviteSemSenha()") > 0, { achou: fonte.indexOf("aceitarConviteSemSenha()") });
  T("e nada mais chama o caminho com senha",
    fonte.indexOf("onclick=\"aceitarConvite()\"") < 0 && fonte.indexOf("function aceitarConvite(") < 0,
    { comSenha: fonte.indexOf("function aceitarConvite(") });
  T("o convite diz à aluna que é a primeira entrada",
    fonte.indexOf("primeira vez") > 0, { achou: fonte.indexOf("primeira vez") });
  T("a tela de criar senha saiu também da lista de telas",
    fonte.indexOf("\"telaConvite\"") < 0, { resto: fonte.indexOf("\"telaConvite\"") });

  // ── quem já tem senha continua entrando por ela ──
  await p.goto(P.endereco("aluna.html"));
  await p.waitForTimeout(2200);
  await p.evaluate(() => {
    const b = [...document.querySelectorAll("button")]
      .filter((x) => /tenho uma senha/i.test(x.textContent))[0];
    if (b) b.click();
  });
  await p.waitForTimeout(600);
  const login = await visiveis();
  T("quem tem senha ainda alcança a tela de senha", login.indexOf("telaLogin") >= 0, login);
  const voltar = await p.evaluate(() => [...document.querySelectorAll("#telaLogin button")]
    .some((x) => /sem senha/i.test(x.textContent)));
  T("e de lá volta ao caminho sem senha", voltar, { voltar });

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 2));
  await b.close();
  fim();
})();

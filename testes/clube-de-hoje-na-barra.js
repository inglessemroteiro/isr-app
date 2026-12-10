// No dia do clube, a barra do início dá o link do encontro.
//
// O QUE A ESCOLA VIU
//
// Uma aluna tinha encontro de clube no mesmo dia. A lista "Esta
// semana" trazia o encontro com a etiqueta "hoje" ao lado, e parava
// aí: não havia nada para clicar. A barra escura do topo, que é o
// primeiro lugar onde se olha, continuava anunciando a aula da turma
// da semana seguinte.
//
// O link do clube existia o tempo todo, guardado no clube, e aparecia
// só para quem abrisse a página de Clubes e soubesse que ele estava
// lá dentro. Quem só queria entrar no encontro não tinha caminho.
//
// O QUE ESTA SUÍTE GUARDA
//
//   — no dia do encontro, a barra do início anuncia o clube e dá o
//     botão de entrar, com o link do clube;
//   — fora do dia, a barra não anuncia clube nenhum. É a mesma regra
//     da sala da aula: link que leva a uma sala vazia não é atalho;
//   — clube presencial não tem link, e nele a barra diz onde é, que é
//     o que a aluna precisa saber para chegar;
//   — a hora é a do relógio DELA. As professoras estão no Brasil e na
//     Holanda, e as alunas em qualquer lugar.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const ctx = await P.novoContexto(b, {
    contexto: { viewport: { width: 1280, height: 1100 } }
  });
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(P.endereco("ISR - Aluna v4.dc.html"));
  await p.waitForTimeout(2500);

  const hojeIso = () => new Date().toISOString().slice(0, 10);
  const semear = (quando, extras) => p.evaluate((cfg) => {
    const C = window.ISRCRM;
    const a = C.getPessoas().filter((x) => x.status === "aluna" && x.turma)[0];
    localStorage.setItem("isr_aluna_id", a.id);
    const c = (C.clubesLista() || [])[0];
    if (!c) return { erro: "sem clube na semente" };
    C.clubeEntrar(c.id, a.id);
    const enc = (c.encontros || []).slice();
    if (!enc.length) enc.push({ n: 1 });
    enc[0] = Object.assign({}, enc[0], { data: cfg.quando, hora: "19:00",
      tema: "Compras no exterior" });
    C.clubeSalvar(Object.assign({}, c, cfg.extras, { encontros: enc }));
    return { aId: a.id, clube: c.nome };
  }, { quando: quando, extras: extras });

  const barra = () => p.evaluate(() => {
    const t = (document.querySelector("main") || document.body).innerText;
    const bt = [...document.querySelectorAll("a")]
      .filter((x) => /Entrar no encontro/.test(x.textContent))[0];
    return { temFaixa: /clube hoje/i.test(t), temBotao: !!bt,
      href: bt ? bt.getAttribute("href") : "",
      texto: (t.match(/clube hoje[\s\S]{0,160}/i) || [""])[0] };
  });

  // ── o encontro é hoje, e o clube tem sala ──
  console.log("— o encontro é hoje —");
  const s1 = await semear(hojeIso(), { link: "https://meet.google.com/clube-de-teste" });
  T("a semente tem um clube", !s1.erro, s1);
  await p.reload();
  await p.waitForTimeout(3200);
  const b1 = await barra();
  T("a barra do início anuncia o clube de hoje", b1.temFaixa === true, b1.texto.slice(0, 160));
  T("com o nome do clube e o número do encontro",
    new RegExp(s1.clube + "[\\s\\S]*encontro 1").test(b1.texto), b1.texto.slice(0, 160));
  T("o botão de entrar está lá", b1.temBotao === true, b1);
  T("e ele leva ao link do clube",
    b1.href === "https://meet.google.com/clube-de-teste", b1.href);
  T("a hora aparece ao lado", /\d{1,2}:\d{2}/.test(b1.texto), b1.texto.slice(0, 160));

  // ── o encontro não é hoje ──
  console.log("\n— o encontro não é hoje —");
  const daqui = new Date(); daqui.setDate(daqui.getDate() + 3);
  await semear(daqui.toISOString().slice(0, 10),
    { link: "https://meet.google.com/clube-de-teste" });
  await p.reload();
  await p.waitForTimeout(3200);
  const b2 = await barra();
  T("fora do dia, a barra não anuncia clube", b2.temFaixa === false, b2.texto.slice(0, 160));
  T("e não há botão de entrar", b2.temBotao === false, b2);

  // ── clube presencial: sem link, com endereço ──
  console.log("\n— clube presencial —");
  await semear(hojeIso(), { link: "", local: "Biblioteca de Amsterdã",
    endereco: "Oosterdokskade 143" });
  await p.reload();
  await p.waitForTimeout(3200);
  const b3 = await barra();
  T("o clube presencial de hoje também é anunciado", b3.temFaixa === true, b3.texto.slice(0, 160));
  T("sem link, não há botão de entrar", b3.temBotao === false, b3);
  T("e a barra diz onde é o encontro",
    /Amsterd|Oosterdokskade/.test(b3.texto), b3.texto.slice(0, 200));

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 2));
  await b.close();
  fim();
})();

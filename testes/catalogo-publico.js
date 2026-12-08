// O catálogo dos clubes numa página aberta, sem login.
//
// A escola quer mostrar os clubes no site dela, com a lotação de
// agora, e um botão por clube que abre o WhatsApp de quem atende com
// a mensagem já escrita.
//
// Quem abre essa página não é aluna: não tem conta, não tem token, e
// não pode ter. Então ela passa por uma porta só — a função
// clubes-publicos —, e essa porta é de leitura, com um recorte
// escolhido à mão.
//
// O QUE ESTA SUÍTE GUARDA, e é a parte que não pode falhar:
//   — clube em rascunho não vaza para a página;
//   — nome de inscrita, link da sala e endereço do local NUNCA saem,
//     porque o link é entrada aberta na aula e o endereço é a casa
//     de alguém;
//   — o nome de quem conduz sai só o primeiro;
//   — a contagem de vagas é a de agora, e vem da mesma base que o app
//     da aluna lê;
//   — sem WhatsApp configurado não há botão, em vez de um botão que
//     abre conversa com ninguém;
//   — e {clube} vira o nome do clube que a pessoa clicou.
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const P = require("./preparar.js");

// A função lê ISR_BASE_URL uma vez, ao ser carregada — como toda
// função do Netlify. Por isso o endereço é posto ANTES do require, e
// o caso "sem base" recarrega o módulo com a variável vazia.
const CAMINHO = path.join(__dirname, "..", "netlify", "functions", "clubes-publicos.js");
process.env.ISR_BASE_URL = "https://script.teste.local/exec";
delete process.env.ISR_BASE_CHAVE;
const fn = require(CAMINHO);
function carregarCom(url) {
  delete require.cache[require.resolve(CAMINHO)];
  const antes = process.env.ISR_BASE_URL;
  if (url === "") delete process.env.ISR_BASE_URL;
  else process.env.ISR_BASE_URL = url;
  const mod = require(CAMINHO);
  process.env.ISR_BASE_URL = antes;
  delete require.cache[require.resolve(CAMINHO)];
  return mod;
}

// As datas dos encontros são contadas a partir de hoje, e não escritas
// à mão: encontro com data fixa envelhece, e a suíte passava a cobrar
// do catálogo um "começa" que não existe mais porque o encontro já
// aconteceu. O que se quer provar é a relação — um encontro adiante
// aparece com a data em que começa —, não o dia 20 de novembro.
function emDias(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  const p2 = (x) => (x < 10 ? "0" : "") + x;
  return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
}

(async () => {
  const { T, fim } = P.placar();
  const erros = [];

  // ── a função, com a base de mentira ────────────────────────────
  console.log("— a porta pública devolve um recorte, não o clube cru —");
  const BASE = {
    atualizadoEm: "2026-11-13T10:00:00.000Z",
    contatoPublico: { nome: "Carla Teste", whatsapp: "+55 11 90000-0000",
      apresentacao: "O texto que a escola escreveu.",
      mensagem: "Oi! Quero participar do clube {clube}. Podemos fazer o meu nivelamento?",
      mensagemEspera: "Oi! Quero participar do clube {clube}. "
        + "Você pode me colocar na lista de espera?" },
    clubes: [
      { id: "cl1", nome: "Movie Lovers", status: "publicado", emoji: "🎬",
        nivel: "A partir do A2", descricao: "Um filme por encontro.",
        professora: "Bárbara Teste Silva", formato: "online",
        dia: "quinta", hora: "20:00", fuso: "America/Sao_Paulo", duracao: "60 min",
        preco: 30,
        vagas: 8, membros: ["p1", "p2", "p3"], espera: ["p9"],
        link: "https://meet.example.com/sala-secreta",
        local: "Rua de Casa, 100 — apto 42",
        pagos: { p1: "2026-10-01" },
        encontros: [{ data: emDias(7), tema: "Cinema Paradiso" },
          { data: emDias(14), tema: "Central do Brasil" }] },
      { id: "cl2", nome: "Chef Traditions", status: "rascunho",
        descricao: "Ainda não foi publicado.", vagas: 6, membros: [] },
      { id: "cl3", nome: "Book Club", status: "publicado",
        nivel: "A partir do B1",
        descricao: "Um livro por ciclo.", professora: "Gabi",
        formato: "presencial", dia: "sábado", hora: "10:00",
        vagas: 4, membros: ["p4", "p5", "p6", "p7"],
        local: "Casa da professora", encontros: [] },
      { id: "cl4", nome: "Apagado Teste", status: "publicado", apagado: "2026-10-01",
        vagas: 5, membros: [] }
    ]
  };

  const comBase = async (dados, env) => {
    const antes = global.fetch;
    const mod = (env && env.url !== undefined) ? carregarCom(env.url) : fn;
    global.fetch = async () => ({
      ok: !(env && env.recusa), status: (env && env.recusa) ? 500 : 200,
      json: async () => ({ data: dados }), text: async () => JSON.stringify({ data: dados })
    });
    try {
      const r = await mod.handler({ httpMethod: "GET" });
      return { status: r.statusCode, d: JSON.parse(r.body), headers: r.headers };
    } finally {
      global.fetch = antes;
    }
  };

  const r = await comBase(BASE);
  T("responde 200", r.status === 200 && r.d.ok === true, r.status);
  T("só os clubes publicados saem",
    r.d.clubes.length === 2
    && r.d.clubes.every(c => !/Chef Traditions|Apagado/.test(c.nome)),
    r.d.clubes.map(c => c.nome));
  const cru = JSON.stringify(r.d);
  T("nenhum id de inscrita sai", !/"p1"|"p2"|"p9"/.test(cru), cru.slice(0, 300));
  T("o link da sala não sai", !/meet\.example\.com/.test(cru), cru.slice(0, 300));
  T("o endereço do local não sai",
    !/Rua de Casa|Casa da professora/.test(cru), cru.slice(0, 300));
  T("quem pagou não sai", !/pagos/.test(cru), cru.slice(0, 300));
  // o teste é sobre a LISTA de quem espera, não sobre a palavra: a
  // mensagem do clube lotado fala em lista de espera, e deve mesmo
  T("a lista de espera não sai",
    r.d.clubes.every(c => !("espera" in c)) && !/"p9"/.test(cru), cru.slice(0, 300));
  const movie = r.d.clubes.filter(c => c.nome === "Movie Lovers")[0];
  T("de quem conduz sai só o primeiro nome",
    movie.professora === "Bárbara" , movie.professora);
  T("a lotação é a de agora",
    movie.vagas === 8 && movie.inscritas === 3 && movie.livres === 5
    && movie.lotado === false, movie);
  const book = r.d.clubes.filter(c => c.nome === "Book Club")[0];
  T("clube cheio é marcado como cheio",
    book.lotado === true && book.livres === 0, book);
  T("os temas dos encontros saem", movie.encontros.length === 2
    && /Cinema Paradiso/.test(movie.encontros[0].tema), movie.encontros);
  T("a ordem é por nome", r.d.clubes[0].nome === "Book Club", r.d.clubes.map(c => c.nome));
  T("o contato vem junto, com só o primeiro nome",
    r.d.contato.whatsapp === "+55 11 90000-0000" && r.d.contato.nome === "Carla",
    r.d.contato);
  T("a resposta pode ser lida de outro domínio",
    r.headers["Access-Control-Allow-Origin"] === "*", r.headers);

  console.log("\n— quando a base não está configurada ou não responde —");
  const semBase = await comBase(BASE, { url: "" });
  T("sem ISR_BASE_URL responde 500 e diz o motivo",
    semBase.status === 500 && semBase.d.motivo === "sem_base", semBase.d);
  const recusou = await comBase(BASE, { recusa: true });
  T("base que recusa vira 502, não página quebrada",
    recusou.status === 502 && recusou.d.motivo === "base_recusou", recusou.d);
  T("e nenhuma dessas respostas traz clube nenhum",
    !semBase.d.clubes && !recusou.d.clubes, { semBase: semBase.d, recusou: recusou.d });

  console.log("\n— os motivos que a função emite estão todos previstos —");
  const fonte = fs.readFileSync(path.join(__dirname, "..", "netlify",
    "functions", "clubes-publicos.js"), "utf8");
  const emitidos = [...fonte.matchAll(/motivo:\s*"([a-z_]+)"/g)].map(m => m[1]);
  const previstos = ["metodo", "sem_base", "base_recusou", "base_fora", "base_demorou"];
  T("nenhum motivo solto",
    emitidos.every(m => previstos.indexOf(m) >= 0), emitidos);

  console.log("\n— o número padrão é um celular brasileiro inteiro —");
  // Número com um dígito a menos abre uma conversa com ninguém, e
  // ninguém descobre até alguém reclamar. Celular do Brasil tem 13
  // dígitos com o país: 55 + DDD de 2 + 9 dígitos.
  const semContato = JSON.parse(JSON.stringify(BASE));
  delete semContato.contatoPublico;
  const padrao = await comBase(semContato);
  const digitos = String(padrao.d.contato.whatsapp).replace(/\D/g, "");
  T("base sem o contato salvo ainda devolve um número",
    !!digitos, padrao.d.contato);
  T("com 13 dígitos", digitos.length === 13, digitos);
  T("começando em 55", digitos.slice(0, 2) === "55", digitos);
  T("e o nono dígito do celular no lugar",
    digitos[4] === "9", digitos);

  console.log("\n— e só GET —");
  const post = await fn.handler({ httpMethod: "POST" });
  T("POST é recusado", post.statusCode === 405, post.statusCode);

  // ── a página, no navegador ─────────────────────────────────────
  console.log("\n— a página desenha os cartões e o botão —");
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const ctx = await P.novoContexto(b, {
    contexto: { viewport: { width: 1100, height: 1400 } }
  });
  const pg = await ctx.newPage();
  pg.on("pageerror", e => erros.push(String(e).slice(0, 220)));
  // a página chama a função; aqui a resposta é servida pelo teste
  const servir = (corpo, status) => pg.route("**/clubes-publicos*", (rota) =>
    rota.fulfill({ status: status || 200, contentType: "application/json",
      body: JSON.stringify(corpo) }));
  await servir(r.d);
  await pg.goto(P.endereco("catalogo.html"));
  await pg.waitForTimeout(1500);

  const tela = await pg.evaluate(() => {
    const t = document.body.innerText.replace(/\s+/g, " ");
    const botoes = [...document.querySelectorAll("a.botao")].map(a => ({
      texto: a.textContent.trim(), href: a.getAttribute("href")
    }));
    return { texto: t, botoes: botoes, cartoes: document.querySelectorAll("article.cartao").length };
  });
  T("os dois clubes publicados viram cartão", tela.cartoes === 2, tela.cartoes);
  T("o nome e a lotação aparecem",
    /Movie Lovers/.test(tela.texto) && /5 vagas/.test(tela.texto), tela.texto.slice(0, 400));
  T("o clube cheio é marcado como lotado",
    /Lotado/.test(tela.texto), tela.texto.slice(0, 500));
  T("cada cartão tem o botão de conversa", tela.botoes.length === 2, tela.botoes);
  const bMovie = tela.botoes.filter(x => x.texto === "Participar")[0];
  const bCheio = tela.botoes.filter(x => /lista de espera/i.test(x.texto))[0];
  T("o clube com vaga convida a participar", !!bMovie, tela.botoes);
  T("o botão abre o WhatsApp no número configurado",
    !!bMovie && /^https:\/\/wa\.me\/5511900000000\?/.test(bMovie.href), tela.botoes);
  T("com o nome do clube dentro da mensagem",
    !!bMovie && /Movie Lovers/.test(decodeURIComponent(bMovie.href)),
    bMovie && decodeURIComponent(bMovie.href));
  T("e falando em nivelamento",
    !!bMovie && /nivelamento/i.test(decodeURIComponent(bMovie.href)),
    bMovie && decodeURIComponent(bMovie.href));
  T("o clube cheio convida para a lista de espera", !!bCheio, tela.botoes);
  // A mensagem do lotado é OUTRA: quem clica ali quer a espera, não o
  // nivelamento. Era a mesma frase nos dois, e quem recebia respondia
  // a coisa errada.
  T("e a mensagem dele pede a lista de espera, não o nivelamento",
    !!bCheio && /lista de espera/i.test(decodeURIComponent(bCheio.href))
    && !/nivelamento/i.test(decodeURIComponent(bCheio.href)),
    bCheio && decodeURIComponent(bCheio.href));
  T("com o nome do clube certo",
    !!bCheio && /Book Club/.test(decodeURIComponent(bCheio.href)),
    bCheio && decodeURIComponent(bCheio.href));

  console.log("\n— o preço, para quem chega pelo site —");
  T("o clube com preço mostra o preço em euro",
    /\u20AC 30/.test(tela.texto), tela.texto.slice(0, 700));
  const precos = await pg.evaluate(() =>
    [...document.querySelectorAll(".fatos .preco")].map(x => x.textContent.trim()));
  T("e o clube sem preço não inventa um",
    precos.length === 1 && precos[0] === "\u20AC 30", precos);

  console.log("\n— o preço vai sempre em euro, venha como vier —");
  // A escola oferta clube em euro para quem chega de fora. O campo é
  // número; qualquer coisa que não seja número vira "sem preço", em
  // vez de aparecer cru no cartão de um site público.
  const moedas = await comBase((() => {
    const d = JSON.parse(JSON.stringify(BASE));
    d.clubes = [
      Object.assign({}, d.clubes[0], { id: "m1", nome: "Inteiro", preco: 30 }),
      Object.assign({}, d.clubes[0], { id: "m2", nome: "Quebrado", preco: 29.9 }),
      Object.assign({}, d.clubes[0], { id: "m3", nome: "Virgula", preco: "24,5" }),
      Object.assign({}, d.clubes[0], { id: "m4", nome: "Zero", preco: 0 }),
      Object.assign({}, d.clubes[0], { id: "m5", nome: "Texto", preco: "combinar" })
    ];
    return d;
  })());
  const achaPreco = (nome) =>
    (moedas.d.clubes.filter(c => c.nome === nome)[0] || {}).preco;
  T("número inteiro sai sem centavos", achaPreco("Inteiro") === "€ 30", moedas.d.clubes);
  T("número quebrado sai com vírgula", achaPreco("Quebrado") === "€ 29,90", moedas.d.clubes);
  T("vírgula digitada é entendida", achaPreco("Virgula") === "€ 24,50", moedas.d.clubes);
  T("zero quer dizer sem preço", achaPreco("Zero") === "", moedas.d.clubes);
  T("e texto solto não vaza para o site", achaPreco("Texto") === "", moedas.d.clubes);

  console.log("\n— o texto do topo é o que a escola escreveu —");
  const topo = await pg.evaluate(() => {
    const el = document.getElementById("chamada");
    return { texto: el.textContent.trim(), escondido: el.hidden };
  });
  T("a apresentação da escola aparece",
    topo.escondido === false && /O texto que a escola escreveu\./.test(topo.texto), topo);
  T("e não há contagem de clubes gerada pela página",
    !/clubes abertos/.test(topo.texto), topo);

  const semApres = JSON.parse(JSON.stringify(r.d));
  semApres.contato.apresentacao = "";
  await servir(semApres);
  await pg.reload();
  await pg.waitForTimeout(1400);
  const topoVazio = await pg.evaluate(() => ({
    escondido: document.getElementById("chamada").hidden,
    texto: document.body.innerText.replace(/\s+/g, " ")
  }));
  T("sem apresentação, o topo é só o título",
    topoVazio.escondido === true, topoVazio.texto.slice(0, 150));
  T("e os clubes continuam lá",
    (await pg.evaluate(() => document.querySelectorAll("article.cartao").length)) === 2,
    topoVazio.texto.slice(0, 150));
  await servir(r.d);
  await pg.reload();
  await pg.waitForTimeout(1400);

  console.log("\n— os filtros só aparecem quando filtram algo —");
  // Com os dois clubes de níveis diferentes e formatos diferentes, os
  // dois filtros valem. O filtro de uma opção só não filtra nada.
  const comFiltros = await pg.evaluate(() => {
    const grupos = [...document.querySelectorAll(".filtro")].map(f => ({
      rotulo: f.querySelector("span").textContent.trim(),
      opcoes: [...f.querySelectorAll("button")].map(b => b.textContent.trim())
    }));
    return { escondido: document.getElementById("filtros").hidden, grupos: grupos };
  });
  T("os dois filtros aparecem", comFiltros.escondido === false
    && comFiltros.grupos.length === 2, comFiltros);
  T("nível traz as opções que existem, mais \"todos\"",
    (comFiltros.grupos.filter(g => g.rotulo === "nível")[0] || {}).opcoes
      .indexOf("todos") === 0, comFiltros.grupos);
  T("e onde separa online de presencial",
    (comFiltros.grupos.filter(g => g.rotulo === "onde")[0] || {}).opcoes
      .join(",") === "todos,online,presencial", comFiltros.grupos);

  const filtrou = await pg.evaluate(() => {
    const onde = [...document.querySelectorAll(".filtro")]
      .filter(f => f.querySelector("span").textContent.trim() === "onde")[0];
    const bt = [...onde.querySelectorAll("button")]
      .filter(b => b.textContent.trim() === "presencial")[0];
    bt.click();
    // a barra é redesenhada no clique, então a pílula é procurada de
    // novo: o nó de antes já saiu da tela
    const agora = [...document.querySelectorAll(".filtro button")]
      .filter(b => b.textContent.trim() === "presencial")[0];
    return {
      cartoes: document.querySelectorAll("article.cartao").length,
      texto: document.body.innerText.replace(/\s+/g, " "),
      marcado: agora && agora.getAttribute("aria-pressed")
    };
  });
  T("filtrar por presencial deixa só o presencial",
    filtrou.cartoes === 1 && /Book Club/.test(filtrou.texto)
    && !/Movie Lovers/.test(filtrou.texto), filtrou);
  T("e a pílula escolhida fica marcada", filtrou.marcado === "true", filtrou);

  const semResultado = await pg.evaluate(() => {
    // presencial continua marcado; somar um nível que só o online tem
    const nivel = [...document.querySelectorAll(".filtro")]
      .filter(f => f.querySelector("span").textContent.trim() === "nível")[0];
    const bt = [...nivel.querySelectorAll("button")]
      .filter(b => /A2/.test(b.textContent))[0];
    if (bt) bt.click();
    return { cartoes: document.querySelectorAll("article.cartao").length,
      texto: document.body.innerText.replace(/\s+/g, " ") };
  });
  T("cruzamento sem resultado diz isso, em vez de ficar vazio",
    semResultado.cartoes === 0 && /Nenhum clube com esses filtros/.test(semResultado.texto),
    semResultado.texto.slice(0, 300));

  console.log("\n— o cartão diz quando o clube começa —");
  await pg.reload();
  await pg.waitForTimeout(1500);
  const comecaEm = await pg.evaluate(() => {
    const t = document.body.innerText.replace(/\s+/g, " ");
    return { texto: t };
  });
  T("o cartão com encontro futuro diz quando começa",
    /começa \d+ \w{3}/.test(comecaEm.texto), comecaEm.texto.slice(0, 600));

  console.log("\n— e a data de CADA encontro, para a pessoa se organizar —");
  const agenda = await pg.evaluate(() => {
    const li = [...document.querySelectorAll(".temas li")].map(x => ({
      texto: x.textContent.trim(), passou: x.className === "passou",
      temData: !!x.querySelector("b")
    }));
    return li;
  });
  T("cada encontro vira uma linha com data e tema",
    agenda.length >= 2 && agenda.every(x => x.temData), agenda);
  T("as duas datas do clube aparecem",
    agenda.some(x => /Cinema Paradiso/.test(x.texto))
    && agenda.some(x => /Central do Brasil/.test(x.texto)), agenda);
  T("escritas por extenso, não em formato de banco",
    agenda.every(x => !/\d{4}-\d{2}-\d{2}/.test(x.texto)), agenda);

  console.log("\n— encontro que já passou fica, apagado —");
  const comPassado = JSON.parse(JSON.stringify(r.d));
  comPassado.clubes.filter(c => c.nome === "Movie Lovers")[0].encontros = [
    { n: 1, tema: "Já aconteceu", quando: "2020-03-10" },
    { n: 2, tema: "Ainda vem", quando: "2099-03-10" }
  ];
  await servir(comPassado);
  await pg.reload();
  await pg.waitForTimeout(1500);
  const passados = await pg.evaluate(() =>
    [...document.querySelectorAll(".temas li")].map(x => ({
      texto: x.textContent.trim(), passou: x.className === "passou" })));
  T("o encontro antigo continua na lista",
    passados.some(x => /Já aconteceu/.test(x.texto)), passados);
  T("marcado como passado",
    passados.filter(x => /Já aconteceu/.test(x.texto))[0].passou === true, passados);
  T("e o que ainda vem não é marcado",
    passados.filter(x => /Ainda vem/.test(x.texto))[0].passou === false, passados);
  await servir(r.d);
  await pg.reload();
  await pg.waitForTimeout(1200);

  console.log("\n— só um nível e um formato: nenhum filtro —");
  const umSo = JSON.parse(JSON.stringify(r.d));
  umSo.clubes = umSo.clubes.slice(0, 1);
  await servir(umSo);
  await pg.reload();
  await pg.waitForTimeout(1500);
  const semFiltro = await pg.evaluate(() => ({
    escondido: document.getElementById("filtros").hidden,
    texto: document.body.innerText.replace(/\s+/g, " ")
  }));
  T("com um clube só, a barra de filtros não aparece",
    semFiltro.escondido === true, semFiltro);

  console.log("\n— sem número configurado, não há botão —");
  await servir(r.d);
  await pg.reload();
  await pg.waitForTimeout(1200);
  const semTel = JSON.parse(JSON.stringify(r.d));
  semTel.contato.whatsapp = "";
  await servir(semTel);
  await pg.reload();
  await pg.waitForTimeout(1500);
  const semBotao = await pg.evaluate(() => ({
    botoes: document.querySelectorAll("a.botao").length,
    cartoes: document.querySelectorAll("article.cartao").length,
    texto: document.body.innerText.replace(/\s+/g, " ")
  }));
  T("os clubes continuam aparecendo", semBotao.cartoes === 2, semBotao);
  T("mas sem botão nenhum", semBotao.botoes === 0, semBotao);
  T("e a página diz que falta configurar o contato",
    /não foi configurado/.test(semBotao.texto), semBotao.texto.slice(-200));

  console.log("\n— quando a função falha, a página explica —");
  await servir({ ok: false, motivo: "base_fora" }, 502);
  await pg.reload();
  await pg.waitForTimeout(1500);
  const falhou = await pg.evaluate(() =>
    document.body.innerText.replace(/\s+/g, " "));
  T("a página não fica girando",
    /Tente de novo em alguns instantes/.test(falhou), falhou.slice(0, 300));
  T("e não mostra cartão nenhum",
    (await pg.evaluate(() => document.querySelectorAll("article.cartao").length)) === 0, falhou);

  console.log("\n— e sem clube publicado a página diz isso —");
  await servir({ ok: true, contato: r.d.contato, clubes: [] });
  await pg.reload();
  await pg.waitForTimeout(1500);
  const vazia = await pg.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
  T("a página aberta sem clube não fica em branco",
    /Nenhum clube aberto agora/.test(vazia), vazia.slice(0, 300));

  T("nenhum erro de página", erros.length === 0, erros);
  await ctx.close();

  // ── A HORA NO RELÓGIO DE QUEM ESTÁ LENDO ──────────────────────
  //
  // Esta página mostrava a hora crua do clube: quem lê no Brasil via
  // "sábado · 20:30" de um clube que acontece às 20:30 em Amsterdã,
  // que aqui é 16:30. E a data do encontro era a de quem conduz, do
  // mesmo jeito — em Jacarta o encontro de sábado à noite é domingo
  // de madrugada.
  console.log("\n— a hora e a data no relógio de quem lê —");
  const CLUBE_FUSO = {
    ok: true,
    contato: r.d.contato,
    clubes: [{
      id: "cl-fuso", nome: "Movie Lovers", emoji: "🎬", nivel: "A partir do A2",
      formato: "online", dia: "sábado", hora: "20:30", duracao: "90 min",
      fuso: "Europe/Amsterdam", professora: "Gabi",
      descricao: "Um filme por encontro.",
      inscritas: 6, vagas: 8, livres: 2, lotado: false, preco: "€ 30",
      encontros: [{ tema: "Cinema Paradiso", quando: "2031-11-22" },
                  { tema: "Central do Brasil", quando: "2031-11-29" }]
    }]
  };
  const esperado = {
    "Europe/Amsterdam": { hora: "20:30", dia: "22 nov", rotulo: "sábado" },
    "America/Sao_Paulo": { hora: "16:30", dia: "22 nov", rotulo: "sábado" },
    "Asia/Jakarta": { hora: "02:30", dia: "23 nov", rotulo: "domingo" }
  };
  for (const tz of Object.keys(esperado)) {
    const c2 = await P.novoContexto(b, {
      contexto: { viewport: { width: 1100, height: 1400 }, timezoneId: tz }
    });
    const pg2 = await c2.newPage();
    const err2 = [];
    pg2.on("pageerror", (e) => err2.push(String(e).slice(0, 220)));
    await pg2.route("**/clubes-publicos*", (rota) => rota.fulfill({
      status: 200, contentType: "application/json", body: JSON.stringify(CLUBE_FUSO) }));
    await pg2.goto(P.endereco("catalogo.html"));
    await pg2.waitForTimeout(1500);
    const t2 = await pg2.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
    const e2 = esperado[tz];
    T(tz + " · a hora semanal é a dele", t2.indexOf(e2.hora) >= 0, t2.slice(0, 320));
    T(tz + " · o dia da semana é o dele",
      t2.indexOf(e2.rotulo) >= 0, t2.slice(0, 320));
    T(tz + " · a data do encontro é a dele",
      t2.indexOf(e2.dia) >= 0, t2.slice(0, 500));
    if (tz !== "Europe/Amsterdam") {
      T(tz + " · a hora de quem conduz não aparece como se fosse a dele",
        t2.indexOf("20:30") < 0, t2.slice(0, 320));
    }
    T(tz + " · sem erro de página", err2.length === 0, err2);
    await c2.close();
  }

  await b.close();
  fim();
})();

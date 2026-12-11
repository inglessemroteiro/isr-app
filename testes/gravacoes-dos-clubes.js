// As gravações dos clubes, a navegação da área da aluna e o título da
// sessão sem a barra solta.
//
// O QUE A ESCOLA PEDIU
//
//   — "podemos fazer o mesmo sistema de assistir as aulas no youtube
//     para os clubes?" Os encontros dos clubes são gravados pelo Meet,
//     cada clube numa pasta, e a aluna não tinha onde assistir;
//   — "toda vez que eu aperto refresh na página, ele volta para a home
//     e quando eu aperto voltar, ele volta para o site anterior";
//   — os títulos das sessões apareciam com uma barra no fim
//     ("Cups, Grams and Spoons |").
//
// O QUE ESTA SUÍTE GUARDA
//
//   — a pasta do clube no Drive acha o clube pelo nome; aula
//     particular e turma não viram clube;
//   — abrir a tela de Gravações publica os encontros gravados do
//     clube, por data, e o de outro ciclo fica de fora;
//   — a aluna do clube vê as gravações na página do clube, com o
//     player (YouTube quando o vídeo já subiu) e a lista para trocar;
//   — o F5 fica na tela em que ela estava, e o "voltar" volta uma tela;
//   — a barra solta no fim do título da sessão sai.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const ctx = await P.novoContexto(b, {
    contexto: { viewport: { width: 1280, height: 1400 } },
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] }
  });
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));

  let pastasFalsas = [];
  await p.route("**/.netlify/functions/gravacoes-da-pasta**", (rota) => rota.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ ok: true, pastas: pastasFalsas }) }));

  // o app da aluna semeia os clubes do exemplo
  await p.goto(P.endereco("ISR - Aluna v4.dc.html"));
  await p.waitForTimeout(2500);

  console.log("— a pasta do Drive acha o clube pelo nome —");
  const cen = await p.evaluate(() => {
    const C = window.ISRCRM;
    const isoDe = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const clube = C.clubesLista().filter(c => c.status === "publicado" && (c.membros || []).length
      && (c.encontros || []).filter(e => e && e.data).length >= 2)[0];
    // dois encontros já passados, para haver o que gravar
    const d1 = new Date(); d1.setDate(d1.getDate() - 14);
    const d2 = new Date(); d2.setDate(d2.getDate() - 7);
    const encontros = clube.encontros.slice();
    encontros[0] = Object.assign({}, encontros[0], { data: isoDe(d1), tema: "Primeiro tema" });
    encontros[1] = Object.assign({}, encontros[1], { data: isoDe(d2), tema: "Segundo tema" });
    C.clubeSalvar(Object.assign({}, clube, { encontros }));
    const velho = new Date(); velho.setDate(velho.getDate() - 90);
    return {
      id: clube.id, nome: clube.nome, aluna: clube.membros[0],
      e1: isoDe(d1), e2: isoDe(d2), velho: isoDe(velho),
      pasta: "CLUB " + clube.nome + " - T. Fulana de Tal (recurring)",
      achou: C.clubeDaPastaDoDrive("CLUB " + clube.nome + " - T. Fulana de Tal (recurring)"),
      particular: C.clubeDaPastaDoDrive("Graça - English Lessons (recurring)"),
      turma: C.clubeDaPastaDoDrive("Basic (A1) MON 7h BR| 11h NL Group Session"),
      outro: C.clubeDaPastaDoDrive("CLUB Clube Que Não Existe Aqui - T. Ninguém")
    };
  });
  T("a pasta CLUB <nome> acha o clube", cen.achou === cen.id, cen);
  T("aula particular e turma não viram clube", cen.particular === "" && cen.turma === "", cen);
  T("pasta de um clube que o sistema não tem não acha nada", cen.outro === "", cen.outro);

  const nomeArq = (data) => cen.pasta + " - " + data.replace(/-/g, "/") + " 20:00 GMT-03:00 – Recording";
  pastasFalsas = [{ id: "pastaDoClubeX", nome: cen.pasta, arquivos: [
    { id: "1ClubeVelhoXXXXXXXXXXXX", nome: nomeArq(cen.velho),
      link: "https://drive.google.com/file/d/1ClubeVelhoXXXXXXXXXXXX/view" },
    { id: "1ClubeEnc1XXXXXXXXXXXXX", nome: nomeArq(cen.e1),
      link: "https://drive.google.com/file/d/1ClubeEnc1XXXXXXXXXXXXX/view" },
    // este já subiu para o YouTube: o Apps Script devolve o link de lá
    { id: "1ClubeEnc2XXXXXXXXXXXXX", nome: nomeArq(cen.e2),
      link: "https://www.youtube.com/watch?v=ClubeEnc2yt" }
  ] }];

  console.log("\n— abrir Gravações publica os encontros do clube —");
  await p.goto(P.endereco("ISR - Gravacoes v3.dc.html"));
  await p.waitForTimeout(3000);
  const gs = await p.evaluate((id) => window.ISRCRM.gravacoesDoClube(id)
    .map(g => ({ data: g.data, link: g.link, pasta: g.pasta })), cen.id);
  T("os dois encontros gravados entraram", gs.length === 2, gs);
  T("o encontro de outro ciclo ficou de fora", !gs.some(g => g.data === cen.velho), gs);
  T("o mais recente vem primeiro, com o link do YouTube",
    gs[0] && gs[0].data === cen.e2 && /youtube\.com\/watch\?v=ClubeEnc2yt/.test(gs[0].link), gs[0]);
  T("e a pasta do clube fica guardada", gs.every(g => /pastaDoClubeX/.test(g.pasta)), gs);

  // abrir de novo não duplica
  await p.goto(P.endereco("ISR - Gravacoes v3.dc.html"));
  await p.waitForTimeout(3000);
  const n2 = await p.evaluate((id) => window.ISRCRM.gravacoesDoClube(id).length, cen.id);
  T("abrir de novo não publica nada repetido", n2 === 2, n2);

  console.log("\n— a aluna do clube assiste na página do clube —");
  const url = P.endereco("ISR - Aluna v4.dc.html") + "?id=" + cen.aluna;
  await p.goto(url + "#clubs");
  await p.waitForTimeout(2500);
  // abre o clube certo, se ela tiver mais de um
  await p.evaluate((nome) => {
    const bt = [...document.querySelectorAll("button")].filter(x => x.innerText.trim() === nome)[0];
    if (bt) bt.click();
  }, cen.nome);
  await p.waitForTimeout(800);
  const pag = await p.evaluate(() => ({
    texto: document.querySelector("main").innerText,
    src: [...document.querySelectorAll("iframe")].map(f => f.src)
  }));
  T("o F5 com #clubs abre a página de Clubes", /Gravações do clube/.test(pag.texto), pag.texto.slice(0, 200));
  T("o player toca o encontro mais recente pelo YouTube",
    pag.src.some(s => /youtube-nocookie\.com\/embed\/ClubeEnc2yt/.test(s)), pag.src);
  T("a lista traz o tema do encontro", /Segundo tema/.test(pag.texto) && /Primeiro tema/.test(pag.texto));
  await p.evaluate(() => {
    const el = [...document.querySelectorAll("[role=button]")].filter(x => /Primeiro tema/.test(x.innerText))[0];
    if (el) el.click();
  });
  await p.waitForTimeout(600);
  const src2 = await p.evaluate(() => [...document.querySelectorAll("iframe")].map(f => f.src));
  T("escolher o outro encontro troca o vídeo",
    src2.some(s => /drive\.google\.com\/file\/d\/1ClubeEnc1XXXXXXXXXXXXX\/preview/.test(s)), src2);

  console.log("\n— recarregar e voltar ficam dentro do site —");
  await p.evaluate(() => {
    const el = [...document.querySelectorAll("nav *, aside *")].filter(x =>
      x.children.length === 0 && x.innerText && x.innerText.trim() === "Biblioteca")[0];
    if (el) el.click();
  });
  await p.waitForTimeout(800);
  const hash1 = await p.evaluate(() => window.location.hash);
  T("ir para a Biblioteca muda o endereço", hash1 === "#biblioteca", hash1);
  await p.reload();
  await p.waitForTimeout(2500);
  const depoisF5 = await p.evaluate(() => ({ hash: window.location.hash,
    t: document.querySelector("main").innerText.slice(0, 300) }));
  T("o F5 fica na Biblioteca", depoisF5.hash === "#biblioteca" && /Biblioteca/.test(depoisF5.t), depoisF5);
  await p.goBack();
  await p.waitForTimeout(1200);
  const depoisVoltar = await p.evaluate(() => ({ hash: window.location.hash,
    t: document.querySelector("main").innerText }));
  T("o voltar volta para Clubes, dentro do site",
    depoisVoltar.hash === "#clubs" && /Gravações do clube/.test(depoisVoltar.t), depoisVoltar.hash);

  console.log("\n— o título da sessão sem a barra solta —");
  const tit = await p.evaluate(() => {
    const C = window.ISRCRM;
    const t = C.turmasAtivas().filter(x => C.planoSessoes(x.id).length)[0];
    const n = C.planoSessoes(t.id)[0].n;
    C.salvarPlano(t.id, n, { titulo: "Cups, Grams and Spoons |" });
    return C.planoDaTurma(t.id, n).titulo;
  });
  T("a barra solta no fim sai", tit === "Cups, Grams and Spoons", tit);

  T("sem erro na página", erros.length === 0, erros);
  await b.close();
  fim();
})();

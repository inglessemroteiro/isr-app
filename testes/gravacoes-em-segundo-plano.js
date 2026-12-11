// Gravação nova chega à aluna sem ninguém abrir a tela de Gravações.
//
// O QUE A ESCOLA PEDIU
//
// "Eu preciso que você arrume os links de forma automática." A leitura
// das pastas do Drive só acontecia na tela de Gravações: se ninguém da
// equipe passasse por lá, a aula gravada não chegava à aluna, e o link
// do Drive não virava o do YouTube.
//
// O QUE ESTA SUÍTE GUARDA
//
//   — abrir uma tela qualquer da equipe confere as pastas sozinha, com
//     a sessão da pessoa, e publica a gravação nova;
//   — o link do Drive vira o do YouTube quando a pasta já traz o vídeo
//     de lá, sem ninguém clicar em nada;
//   — abrir de novo dentro da mesma hora não pede o Drive outra vez.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const ctx = await P.novoContexto(b, {
    contexto: { viewport: { width: 1280, height: 900 } },
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] }
  });
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));

  let pastasFalsas = [];
  const pedidos = [];
  await p.route("**/.netlify/functions/gravacoes-da-pasta**", async (rota) => {
    const req = rota.request();
    pedidos.push({ url: req.url(), auth: req.headers()["authorization"] || "" });
    return rota.fulfill({ status: 200, contentType: "application/json",
      body: JSON.stringify({ ok: true, pastas: pastasFalsas }) });
  });

  await p.goto(P.endereco("ISR - Painel v3.dc.html"));
  // monta o Drive de mentira com uma turma da própria página, antes
  // de a conferência em segundo plano sair (ela espera uns segundos)
  const prep = await p.evaluate(() => {
    const C = window.ISRCRM;
    const isoDe = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const hoje = isoDe(new Date());
    const seg = new Date(); seg.setDate(seg.getDate() - 35 - ((seg.getDay() + 6) % 7));
    const linhas = [];
    for (let n = 1; n <= 10; n++) {
      const ini = new Date(seg); ini.setDate(seg.getDate() + 7 * (n - 1));
      const fim = new Date(ini); fim.setDate(ini.getDate() + 4);
      linhas.push({ n, ini: isoDe(ini), fim: isoDe(fim) });
    }
    C.definirCalendarioDoCiclo(linhas, {});
    const t = C.turmasAtivas().filter((x) => {
      const d = C.datasDasSessoes(x.id);
      return [1, 2].every((n) => d[n] && d[n].data && d[n].data <= hoje);
    })[0];
    if (!t) return null;
    const dia = /\b(MON|TUE|WED|THU|FRI|SAT|SUN)\b/i.exec(t.turma)[1];
    const hora = /(\d{1,2})\s*h\s*BR/i.exec(t.turma)[1];
    const nivel = (/\b(A0|A1|A2|B1|B2|C1)\b/.exec(t.nivel) || [""])[0];
    const d = C.datasDasSessoes(t.id);
    const label = t.nivel + " · " + t.turma;
    // a aula 2 ainda está com o link do Drive, de antes do YouTube
    C.setGravacaoDaAula(label, d[2].data, "https://drive.google.com/file/d/1ArqAula2NoDriveXXXX/view", "Aula 2");
    return { label, pasta: "Group (" + nivel + ") " + dia + " " + hora + "h BR| 99h NL Group Session",
      d1: d[1].data, d2: d[2].data };
  });
  T("há uma turma com duas aulas já dadas para a suíte", !!prep, prep);
  const arq = (id, data, link) => ({ id, nome: "Turma - " + data.replace(/-/g, "/") + " 09:00 – Recording",
    link: link || "https://drive.google.com/file/d/" + id + "/view" });
  pastasFalsas = [{ id: "pastaDaTurmaX", nome: prep.pasta, arquivos: [
    arq("1ArqAula1NoDriveXXXX", prep.d1),
    // o Apps Script já devolve o link do YouTube para o arquivo que subiu
    arq("1ArqAula2NoDriveXXXX", prep.d2, "https://www.youtube.com/watch?v=AbCdEfGhIjK")
  ] }];

  console.log("— abrir o Painel confere as pastas sozinho —");
  await p.waitForTimeout(9000);
  const raiz = pedidos.filter((x) => /raiz=/.test(x.url));
  T("o Painel pediu a pasta geral sem abrir a tela de Gravações", raiz.length === 1, pedidos.map((x) => x.url));
  T("e mandou a sessão da pessoa", raiz.length === 1 && /^Bearer .+/.test(raiz[0].auth));
  const depois = await p.evaluate((prep) => {
    const C = window.ISRCRM;
    return { a1: (C.gravacaoDaAula(prep.label, prep.d1) || {}).link || "",
      a2: (C.gravacaoDaAula(prep.label, prep.d2) || {}).link || "",
      pasta: (C.gravacaoDaAula(prep.label, prep.d1) || {}).pasta || "" };
  }, prep);
  T("a gravação nova foi publicada", /1ArqAula1NoDriveXXXX/.test(depois.a1), depois);
  T("o link do Drive virou o do YouTube sozinho", depois.a2 === "https://www.youtube.com/watch?v=AbCdEfGhIjK", depois);
  T("e a pasta da turma ficou guardada", /pastaDaTurmaX/.test(depois.pasta), depois);

  console.log("\n— dentro da mesma hora, não pede de novo —");
  await p.goto(P.endereco("ISR - Painel v3.dc.html"));
  await p.waitForTimeout(8000);
  T("reabrir o Painel não pediu o Drive outra vez",
    pedidos.filter((x) => /raiz=/.test(x.url)).length === 1, pedidos.length);

  T("sem erro na página", erros.length === 0, erros);
  await b.close();
  fim();
})();

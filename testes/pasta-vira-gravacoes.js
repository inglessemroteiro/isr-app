// A pasta do Drive vira as gravações das aulas.
//
// O QUE A ESCOLA PEDIU
//
// O Meet grava a aula e deixa o arquivo numa pasta do Drive, uma
// pasta por turma, com a data da aula no nome do arquivo. Publicar
// isso era abrir a pasta, abrir cada arquivo, copiar o link e colar
// um por um na chamada da aula. Sete aulas por turma, oito turmas,
// toda semana — e o engano fácil é copiar o link da PASTA, que
// funciona e leva a aluna a procurar o vídeo dentro.
//
// A REGRA DA ESCOLA, e só ela: a pasta de uma turma guarda as
// gravações dela na ordem em que aconteceram. A gravação mais antiga é
// a aula 1, a segunda mais antiga é a aula 2, e assim segue.
//
// A data no nome do arquivo serve para UMA coisa: pôr a pasta em
// ordem. Casar arquivo e aula pela data era o item de bloqueio — um
// feriado, uma aula remarcada ou uma chamada não lançada desencontrava
// as duas datas, e a gravação ficava de fora estando na pasta certa,
// na ordem certa.
//
// O QUE ESTA SUÍTE GUARDA
//
//   — a data sai do nome, nas formas que o Meet e a escola usam, e
//     nome sem data não vira data nenhuma;
//   — a fila vai da gravação mais antiga para a mais recente, mesmo
//     que a pasta devolva os arquivos fora de ordem, e a posição na
//     fila é o número da aula;
//   — cada gravação recebe a data DA AULA dela, que é a do calendário
//     do ciclo, e não a data escrita no nome do arquivo;
//   — arquivo sem data no nome não entra na fila: não há como saber
//     que lugar ele ocupa, e enfiá-lo no fim empurraria uma gravação
//     para a aula errada;
//   — arquivo que sobra, quando a pasta tem mais do que o programa tem
//     aulas, fica de fora à vista, e nenhuma aula recebe duas;
//   — aplicar grava o link do ARQUIVO, e não o da pasta;
//   — o que já tinha gravação não é escrito por cima sem que se peça:
//     a escola pode ter colado a certa à mão, e um lote não desfaz
//     isso sozinho.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const ctx = await P.novoContexto(b, {
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] }
  });
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(P.endereco("ISR - Painel v3.dc.html"));
  await p.waitForTimeout(2800);

  console.log("— a data sai do nome do arquivo —");
  const datas = await p.evaluate(() => {
    const C = window.ISRCRM;
    const f = C.dataNoNomeDaGravacao;
    return {
      meet: f(" Turma Teste Group Session - 2026/12/07 12:59 GMT-03:00 – Recording"),
      comPonto: f("Aula 2026.11.30 gravação"),
      brasileira: f("Aula de 07/12/2026"),
      umDigito: f("Turma - 2026/1/5 09:00 – Recording"),
      semData: f("Turma Teste – Recording"),
      vazio: f(""),
      nulo: f(null)
    };
  });
  T("a forma do Meet é lida", datas.meet === "2026-12-07", datas);
  T("com ponto também", datas.comPonto === "2026-11-30", datas);
  T("a forma brasileira também", datas.brasileira === "2026-12-07", datas);
  T("um dígito vira dois", datas.umDigito === "2026-01-05", datas);
  T("nome sem data não vira data", datas.semData === "", datas);
  T("vazio e nulo também não", datas.vazio === "" && datas.nulo === "", datas);

  console.log("\n— o endereço da pasta —");
  const ids = await p.evaluate(() => {
    const C = window.ISRCRM;
    const f = C.idDaPastaDoDrive;
    return {
      comU: f("https://drive.google.com/drive/u/0/folders/1PastaDeTesteAAAAAAAA"),
      simples: f("https://drive.google.com/drive/folders/1PastaDeTesteAAAAAAAA"),
      soId: f("1PastaDeTesteAAAAAAAA"),
      arquivo: f("https://drive.google.com/file/d/1ArquivoAAAAAAAAAAAA/view"),
      lixo: f("não é link")
    };
  });
  T("o id sai do endereço, nas duas formas",
    ids.comU === "1PastaDeTesteAAAAAAAA" && ids.simples === "1PastaDeTesteAAAAAAAA", ids);
  T("o id sozinho também vale", ids.soId === "1PastaDeTesteAAAAAAAA", ids);
  T("endereço de arquivo não é pasta", ids.arquivo === "", ids);
  T("texto que não é endereço não vira id", ids.lixo === "", ids);

  console.log("\n— a ordem da pasta é a ordem das aulas —");
  const casou = await p.evaluate(() => {
    const C = window.ISRCRM;
    const t = (C.turmasLista() || [])
      .filter((x) => (C.planoSessoes(x.id) || []).length >= 4)[0];
    const label = t.nivel + " · " + t.turma;
    const d = C.datasDasSessoes(t.id);
    const dt = (n) => (d[n] ? d[n].data : "");
    // a aula 2 já tem gravação colada à mão
    C.setGravacaoDaAula(label, dt(2),
      "https://drive.google.com/file/d/1ColadaAMaoAAAAAAAA/view", "Aula");
    // os arquivos chegam FORA de ordem de propósito: é a data do nome
    // que põe a fila em ordem, e não a ordem em que a pasta devolveu
    const arquivos = [
      { id: "1CCC", nome: "Turma - 2026/11/23 09:00 – Recording",
        link: "https://drive.google.com/file/d/1CCC/view" },
      { id: "1AAA", nome: "Turma - 2026/11/09 09:00 – Recording",
        link: "https://drive.google.com/file/d/1AAA/view" },
      { id: "1EEE", nome: "Arquivo sem data nenhuma",
        link: "https://drive.google.com/file/d/1EEE/view" },
      { id: "1BBB", nome: "Turma - 2026/11/16 09:00 – Recording",
        link: "https://drive.google.com/file/d/1BBB/view" }
    ];
    const r = C.casarGravacoesComAulas(label, arquivos);
    return { label: label,
      s1: dt(1), s2: dt(2), s3: dt(3),
      casados: r.casados.map((c) => ({ n: c.n, data: c.data,
        id: c.arquivo.id, jaTinha: !!c.jaTinha })),
      semData: (r.semData || []).map((x) => x.arquivo.id),
      semAula: (r.semAula || []).length,
      semCalendario: (r.semCalendario || []).length };
  });
  T("três arquivos com data entram na fila",
    casou.casados.length === 3, casou.casados);
  T("a gravação mais antiga é a aula 1",
    casou.casados[0] && casou.casados[0].n === 1
    && casou.casados[0].id === "1AAA", casou.casados);
  T("a segunda mais antiga é a aula 2",
    casou.casados[1] && casou.casados[1].n === 2
    && casou.casados[1].id === "1BBB", casou.casados);
  T("a terceira é a aula 3",
    casou.casados[2] && casou.casados[2].n === 3
    && casou.casados[2].id === "1CCC", casou.casados);
  T("cada uma recebe a data da aula dela, e não a do nome do arquivo",
    casou.casados[0].data === casou.s1
    && casou.casados[1].data === casou.s2
    && casou.casados[2].data === casou.s3, casou);
  T("o arquivo sem data fica fora da ordem, à vista",
    casou.semData.length === 1 && casou.semData[0] === "1EEE", casou.semData);
  T("a aula que já tinha gravação vem marcada",
    casou.casados.filter((x) => x.jaTinha).length === 1, casou.casados);

  console.log("\n— aplicar —");
  const aplicou = await p.evaluate((label) => {
    const C = window.ISRCRM;
    const arquivos = [
      { id: "1AAA", nome: "Turma - 2026/11/09 09:00 – Recording",
        link: "https://drive.google.com/file/d/1AAA/view" },
      { id: "1BBB", nome: "Turma - 2026/11/16 09:00 – Recording",
        link: "https://drive.google.com/file/d/1BBB/view" },
      { id: "1CCC", nome: "Turma - 2026/11/23 09:00 – Recording",
        link: "https://drive.google.com/file/d/1CCC/view" }
    ];
    const r = C.casarGravacoesComAulas(label, arquivos);
    const feito = C.aplicarGravacoesDaPasta(r.casados);
    const lido = (d) => {
      const g = C.gravacaoDaAula(label, d);
      return g ? { link: g.link, titulo: g.titulo || "" } : { link: "", titulo: "" };
    };
    return { feito: feito,
      um: lido(r.casados[0].data), dois: lido(r.casados[1].data),
      tres: lido(r.casados[2].data) };
  }, casou.label);
  T("as duas aulas sem gravação foram preenchidas",
    aplicou.feito.gravadas === 2, aplicou.feito);
  T("com o link do ARQUIVO, e não o da pasta",
    /\/file\/d\/1AAA\//.test(aplicou.um.link)
    && /\/file\/d\/1CCC\//.test(aplicou.tres.link), aplicou);
  T("e o nome da gravação é o número da aula",
    aplicou.um.titulo === "Aula 1" && aplicou.tres.titulo === "Aula 3", aplicou);
  T("a que já tinha gravação não foi escrita por cima",
    /1ColadaAMao/.test(aplicou.dois.link), aplicou.dois);
  T("e ela conta como pulada", aplicou.feito.pulados === 1, aplicou.feito);

  console.log("\n— por cima, quando se pede —");
  const porCima = await p.evaluate((label) => {
    const C = window.ISRCRM;
    // uma pasta de um arquivo só: ele é a aula 1
    const arquivos = [{ id: "1ZZZ", nome: "Turma - 2026/11/16 09:00 – Recording",
      link: "https://drive.google.com/file/d/1ZZZ/view" }];
    const r = C.casarGravacoesComAulas(label, arquivos);
    C.aplicarGravacoesDaPasta(r.casados, { porCima: true });
    const g = C.gravacaoDaAula(label, r.casados[0].data);
    return { n: r.casados[0].n, link: g ? g.link : "" };
  }, casou.label);
  T("um arquivo sozinho é a aula 1", porCima.n === 1, porCima);
  T("pedindo por cima, a gravação é trocada",
    /\/file\/d\/1ZZZ\//.test(porCima.link), porCima);

  console.log("\n— mais arquivos do que aulas —");
  const sobrando = await p.evaluate((label) => {
    const C = window.ISRCRM;
    const t = (C.turmasLista() || [])
      .filter((x) => (x.nivel + " · " + x.turma) === label)[0];
    const quantas = (C.planoSessoes(t.id) || []).filter((s) => s && s.n).length;
    const arquivos = [];
    for (let i = 0; i < quantas + 2; i++) {
      const dia = ("0" + (i + 1)).slice(-2);
      arquivos.push({ id: "1F" + i, nome: "Turma - 2026/03/" + dia + " – Recording",
        link: "https://drive.google.com/file/d/1F" + i + "/view" });
    }
    const r = C.casarGravacoesComAulas(label, arquivos);
    return { quantas: quantas, casados: r.casados.length,
      semAula: (r.semAula || []).length };
  }, casou.label);
  T("os dois arquivos que sobram ficam de fora, à vista",
    sobrando.semAula === 2, sobrando);
  T("e nenhuma aula recebe duas gravações",
    sobrando.casados === sobrando.quantas, sobrando);

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 2));
  await b.close();
  fim();
})();

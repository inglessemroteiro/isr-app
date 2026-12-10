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
// A data está no nome do arquivo. O sistema passa a lê-la e a casar
// cada arquivo com a aula daquele dia.
//
// O QUE ESTA SUÍTE GUARDA
//
//   — a data sai do nome, nas formas que o Meet e a escola usam, e
//     nome sem data não vira data nenhuma: chutar aqui publicaria a
//     aula errada para a turma inteira;
//   — o arquivo casa com a aula que tem CHAMADA naquela data, e o que
//     não acha aula fica de fora, à vista;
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

  console.log("\n— casar os arquivos com as aulas —");
  const casou = await p.evaluate(() => {
    const C = window.ISRCRM;
    const turma = "Turma Teste · MON 09:00";
    const a = C.getPessoas().filter((x) => x.status === "aluna")[0];
    const pres = {}; pres[a.id] = "presente";
    // três aulas com chamada
    ["2026-11-09", "2026-11-16", "2026-11-23"].forEach((d) => {
      C.salvarChamada(turma, d, pres, "Gabi Teste", {}, { topico: "Aula " + d });
    });
    // a do meio já tem gravação colada à mão
    C.setGravacaoDaAula(turma, "2026-11-16",
      "https://drive.google.com/file/d/1ColadaAMaoAAAAAAAA/view", "Aula");
    const arquivos = [
      { id: "1AAA", nome: "Turma - 2026/11/09 09:00 – Recording",
        link: "https://drive.google.com/file/d/1AAA/view" },
      { id: "1BBB", nome: "Turma - 2026/11/16 09:00 – Recording",
        link: "https://drive.google.com/file/d/1BBB/view" },
      { id: "1CCC", nome: "Turma - 2026/11/23 09:00 – Recording",
        link: "https://drive.google.com/file/d/1CCC/view" },
      { id: "1DDD", nome: "Turma - 2026/11/30 09:00 – Recording",
        link: "https://drive.google.com/file/d/1DDD/view" },
      { id: "1EEE", nome: "Arquivo sem data nenhuma",
        link: "https://drive.google.com/file/d/1EEE/view" }
    ];
    const r = C.casarGravacoesComAulas(turma, arquivos);
    return { turma: turma,
      casados: r.casados.map((c) => c.data + (c.jaTinha ? " (já tinha)" : "")),
      semAula: r.semAula.map((x) => x.data),
      semData: r.semData.map((x) => x.nome),
      bruto: r };
  });
  T("os três arquivos com aula casam", casou.casados.length === 3, casou.casados);
  T("o arquivo de uma data sem chamada fica de fora, à vista",
    casou.semAula.length === 1 && casou.semAula[0] === "2026-11-30", casou.semAula);
  T("o arquivo sem data fica de fora também",
    casou.semData.length === 1, casou.semData);
  T("a aula que já tinha gravação vem marcada",
    casou.casados.filter((x) => /já tinha/.test(x)).length === 1, casou.casados);

  console.log("\n— aplicar —");
  const aplicou = await p.evaluate((turma) => {
    const C = window.ISRCRM;
    const arquivos = [
      { id: "1AAA", nome: "Turma - 2026/11/09 09:00 – Recording",
        link: "https://drive.google.com/file/d/1AAA/view" },
      { id: "1BBB", nome: "Turma - 2026/11/16 09:00 – Recording",
        link: "https://drive.google.com/file/d/1BBB/view" },
      { id: "1CCC", nome: "Turma - 2026/11/23 09:00 – Recording",
        link: "https://drive.google.com/file/d/1CCC/view" }
    ];
    const r = C.casarGravacoesComAulas(turma, arquivos);
    const feito = C.aplicarGravacoesDaPasta(r.casados);
    const lido = (d) => {
      const g = C.gravacaoDaAula(turma, d);
      return g ? g.link : "";
    };
    return { feito: feito,
      nove: lido("2026-11-09"), dezesseis: lido("2026-11-16"), vinteTres: lido("2026-11-23") };
  }, casou.turma);
  T("as duas aulas sem gravação foram preenchidas",
    aplicou.feito.gravadas === 2, aplicou.feito);
  T("com o link do ARQUIVO, e não o da pasta",
    /\/file\/d\/1AAA\//.test(aplicou.nove) && /\/file\/d\/1CCC\//.test(aplicou.vinteTres),
    aplicou);
  T("a que já tinha gravação não foi escrita por cima",
    /1ColadaAMao/.test(aplicou.dezesseis), aplicou.dezesseis);
  T("e ela conta como pulada", aplicou.feito.pulados === 1, aplicou.feito);

  console.log("\n— por cima, quando se pede —");
  const porCima = await p.evaluate((turma) => {
    const C = window.ISRCRM;
    const arquivos = [{ id: "1BBB", nome: "Turma - 2026/11/16 09:00 – Recording",
      link: "https://drive.google.com/file/d/1BBB/view" }];
    const r = C.casarGravacoesComAulas(turma, arquivos);
    C.aplicarGravacoesDaPasta(r.casados, { porCima: true });
    const g = C.gravacaoDaAula(turma, "2026-11-16");
    return g ? g.link : "";
  }, casou.turma);
  T("pedindo por cima, a gravação é trocada",
    /\/file\/d\/1BBB\//.test(porCima), porCima);

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 2));
  await b.close();
  fim();
})();

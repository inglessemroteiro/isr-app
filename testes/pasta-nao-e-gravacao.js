// Pasta não é gravação, e a tela não promete o que o link não entrega.
//
// O QUE A ESCOLA MOSTROU
//
// A gravação de uma aula estava publicada como o endereço da PASTA do
// Drive, e não o do arquivo. Os dois endereços são parecidos, e copiar
// o da pasta é o engano fácil: no Drive, estar dentro da pasta e
// clicar em Compartilhar dá o link DELA.
//
// O link funciona, e por isso ninguém percebe. O que a aluna recebe é
// uma lista de arquivos para procurar dentro, enquanto a tela ao redor
// diz "a gravação desta aula". É o mesmo defeito do botão que leva a
// uma sala vazia: a tela promete o que o link não cumpre.
//
// A pasta continua valendo, porque há aula com mais de um arquivo. O
// que muda é que as duas pontas passam a saber o que é.
//
// O QUE ESTA SUÍTE GUARDA
//
//   — o sistema sabe distinguir pasta de arquivo, nas duas formas do
//     endereço do Drive;
//   — pasta não vira quadro de vídeo, e o arquivo continua virando;
//   — na tela da aluna, a pasta é anunciada como pasta, e a linha da
//     lista diz pasta e não "gravação publicada";
//   — a aula com o arquivo continua dizendo gravação, porque o que
//     mudou não pode estragar o caso certo.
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

  console.log("— pasta e arquivo são coisas diferentes —");
  const quem = await p.evaluate(() => {
    const C = window.ISRCRM;
    const pasta = "https://drive.google.com/drive/u/0/folders/1PastaDeTesteAAAAAAAAAAAA";
    const pasta2 = "https://drive.google.com/drive/folders/1PastaDeTesteAAAAAAAAAAAA";
    const arq = "https://drive.google.com/file/d/1ArquivoDeTesteAAAAAAAAAA/view";
    return {
      pastaEhPasta: C.ehPastaDoDrive(pasta),
      pasta2EhPasta: C.ehPastaDoDrive(pasta2),
      arquivoEhPasta: C.ehPastaDoDrive(arq),
      vazioEhPasta: C.ehPastaDoDrive(""),
      pastaTocaria: !!C.videoIncorporado(pasta),
      arquivoToca: !!C.videoIncorporado(arq)
    };
  });
  T("o endereço de pasta é reconhecido como pasta",
    quem.pastaEhPasta === true && quem.pasta2EhPasta === true, quem);
  T("o endereço de arquivo não é pasta", quem.arquivoEhPasta === false, quem);
  T("link vazio não é pasta", quem.vazioEhPasta === false, quem);
  T("pasta não vira quadro de vídeo", quem.pastaTocaria === false, quem);
  T("e o arquivo continua virando", quem.arquivoToca === true, quem);

  console.log("\n— na tela da aluna —");
  const semeou = await p.evaluate(() => {
    const C = window.ISRCRM;
    const a = C.getPessoas().filter((x) => x.status === "aluna" && x.turma)[0];
    localStorage.setItem("isr_aluna_id", a.id);
    const cham = C.chamadasAll();
    const minhas = Object.keys(cham).map((k) => cham[k])
      .filter((ch) => ch && ch.presencas && (a.id in ch.presencas) && ch.turma === a.turma)
      .sort((x, y) => (x.data < y.data ? 1 : -1));
    if (!minhas[0]) return { ok: false };
    C.setGravacaoDaAula(a.turma, minhas[0].data,
      "https://drive.google.com/drive/u/0/folders/1PastaDeTesteAAAAAAAAAAAA", "Aula");
    return { ok: true, turma: minhas[0].turma, data: minhas[0].data,
      outra: minhas[1] ? minhas[1].data : "" };
  });
  T("a semente tem uma aula desta aluna", semeou.ok === true, semeou);

  const abrir = async () => {
    await p.reload();
    await p.waitForTimeout(3000);
    await p.evaluate(() => {
      const e = [...document.querySelectorAll("*")]
        .filter((x) => x.children.length === 0
          && x.textContent.trim() === "Gravações das Aulas")[0];
      if (e) e.click();
    });
    await p.waitForTimeout(1500);
    return p.evaluate(() => ({
      texto: (document.querySelector("main") || document.body).innerText.replace(/\s+/g, " "),
      iframes: [...document.querySelectorAll("iframe")].length
    }));
  };

  const comPasta = await abrir();
  T("a tela anuncia a pasta como pasta",
    /a pasta desta aula/i.test(comPasta.texto), comPasta.texto.slice(0, 220));
  T("e diz que a gravação está dentro dela",
    /procurar a grava(ç|c)(ã|a)o dentro/i.test(comPasta.texto), comPasta.texto.slice(0, 220));
  T("não promete \"a gravação desta aula\"",
    !/▷ grava(ç|c)(ã|a)o da aula/i.test(comPasta.texto), comPasta.texto.slice(0, 220));
  T("e não abre quadro de vídeo nenhum", comPasta.iframes === 0, comPasta.iframes);
  T("a linha da lista diz pasta, e não gravação publicada",
    /pasta desta aula/i.test(comPasta.texto), comPasta.texto.slice(0, 400));

  console.log("\n— e a aula com o arquivo continua como era —");
  await p.evaluate((s) => {
    const C = window.ISRCRM;
    C.setGravacaoDaAula(s.turma, s.data,
      "https://drive.google.com/file/d/1ArquivoDeTesteAAAAAAAAAA/view", "Aula");
  }, semeou);
  const comArquivo = await abrir();
  T("com o arquivo, a aula toca na própria página",
    comArquivo.iframes >= 1, comArquivo.iframes);
  T("e a linha volta a dizer gravação publicada",
    /grava(ç|c)(ã|a)o publicada/i.test(comArquivo.texto), comArquivo.texto.slice(0, 400));

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 2));
  await b.close();
  fim();
})();

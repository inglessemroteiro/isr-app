// A página da turma: a aula toca aqui, e a tarefa volta para a escola.
//
// O QUE A ESCOLA PEDIU, E O QUE ESTA SUÍTE GUARDA
//
// "Meu caderno" e "Review" eram duas portas em "estudar", e a aluna
// tinha de saber de antemão em qual delas estava o que ela queria. No
// lugar das duas entra UMA página, com o nome da turma no título:
//
//   — a lista de aulas, e a estrela de marcar a aula a que ela quer
//     voltar. Favorito que só existe num aparelho não é favorito, então
//     ele viaja no pacote que vai ao banco;
//   — a GRAVAÇÃO TOCANDO na página. O link abria numa aba do Drive, e
//     sair da página para assistir era perder o lugar. Serviço que não
//     sabemos tocar aqui mostra o link, e não um quadro preto;
//   — a tarefa de casa, que é campo PRÓPRIO do plano — não o roteiro da
//     aula repetido —, e a entrega: o que ela escreve volta para a
//     professora, e a resposta da professora volta para ela;
//   — o que ela escreveu no caderno, em leitura. O caderno ao vivo saiu
//     da tela por decisão da escola; o texto dela não sai com ele.
//
// E guarda a regra que já custou caro duas vezes: o registro é
// REMENDADO, nunca trocado. A aluna reescrever o texto não apaga a
// correção da professora, e a professora corrigir não apaga o texto da
// aluna.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });

  // ── a parte de dados, sem tela ───────────────────────────────
  const ctxD = await P.novoContexto(b, {
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] }
  });
  const pd = await ctxD.newPage();
  const errosD = []; pd.on("pageerror", (e) => errosD.push(String(e).slice(0, 220)));
  await pd.goto(P.endereco("ISR - Painel v3.dc.html"));
  await pd.waitForTimeout(2800);

  console.log("— o endereço que toca na página —");
  const emb = await pd.evaluate(() => {
    const C = window.ISRCRM;
    const f = (u) => { const r = C.videoIncorporado(u); return r ? r.src : ""; };
    return {
      driveView: f("https://drive.google.com/file/d/1AbCdEfGhIjKlMnO/view?usp=sharing"),
      driveOpen: f("https://drive.google.com/open?id=1AbCdEfGhIjKlMnO"),
      youtube: f("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s"),
      youtuBe: f("https://youtu.be/dQw4w9WgXcQ"),
      vimeo: f("https://vimeo.com/123456789"),
      loom: f("https://www.loom.com/share/abcdef123456"),
      zip: f("https://exemplo.invalido/aula.zip"),
      vazio: f(""),
      precisaAberto: (C.videoIncorporado(
        "https://drive.google.com/file/d/1AbCdEfGhIjKlMnO/view") || {}).precisaAberto
    };
  });
  T("o link do Drive vira o endereço que toca embutido",
    emb.driveView === "https://drive.google.com/file/d/1AbCdEfGhIjKlMnO/preview", emb);
  T("e a outra forma do mesmo link também",
    emb.driveOpen === "https://drive.google.com/file/d/1AbCdEfGhIjKlMnO/preview", emb);
  T("o YouTube vai pelo domínio que não rastreia quem assistiu",
    /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ$/.test(emb.youtube), emb);
  T("e a forma curta dele também",
    /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ$/.test(emb.youtuBe), emb);
  T("o Vimeo e o Loom também têm endereço próprio",
    /player\.vimeo\.com\/video\/123456789$/.test(emb.vimeo)
    && /loom\.com\/embed\/abcdef123456$/.test(emb.loom), emb);
  // serviço desconhecido NÃO inventa um quadro: a tela mostra o link
  T("o que não sabemos tocar não devolve endereço", emb.zip === "", emb);
  T("e link vazio também não", emb.vazio === "", emb);
  T("o Drive avisa que o arquivo precisa estar aberto", emb.precisaAberto === true, emb);

  console.log("\n— a aula marcada é dela, e viaja —");
  const fav = await pd.evaluate(() => {
    const C = window.ISRCRM;
    const a = C.getPessoas().filter((x) => x.status === "aluna" && x.turma)[0];
    const antes = C.ehFavorita(a.id, a.turma, "2031-05-05");
    const marcou = C.favoritarAula(a.id, a.turma, "2031-05-05");
    C.favoritarAula(a.id, a.turma, "2031-05-12");
    const duas = Object.keys(C.favoritosDaAluna(a.id)).length;
    const desmarcou = C.favoritarAula(a.id, a.turma, "2031-05-05");
    const sobrou = Object.keys(C.favoritosDaAluna(a.id)).length;
    const d = C.payloadLocal();
    return { antes, marcou, duas, desmarcou,
      sobrou, viaja: !!(d.favoritos && d.favoritos[a.id]),
      aId: a.id, turma: a.turma };
  });
  T("a aula nasce sem estrela", fav.antes === false, fav);
  T("a estrela marca", fav.marcou === true, fav);
  T("marcar uma segunda aula não apaga a primeira", fav.duas === 2, fav);
  T("a mesma estrela desmarca", fav.desmarcou === false && fav.sobrou === 1, fav);
  T("e o que ela marcou vai no pacote que vai ao banco", fav.viaja, fav);

  console.log("\n— a entrega e a correção não se apagam —");
  const ent = await pd.evaluate((c) => {
    const C = window.ISRCRM;
    const r1 = C.entregarTarefa(c.aId, c.turma, "2031-05-05", { texto: "Minha tarefa" });
    C.comentarEntrega(c.aId, c.turma, "2031-05-05", "Troque went por gone", "Gabi");
    // ela reescreve: a correção tem de ficar
    const r2 = C.entregarTarefa(c.aId, c.turma, "2031-05-05", { texto: "Minha tarefa corrigida" });
    // a professora escreve de novo: o texto dela tem de ficar
    const r3 = C.comentarEntrega(c.aId, c.turma, "2031-05-05", "Agora sim", "Gabi");
    const daTurma = C.entregasDaAula(c.turma, "2031-05-05");
    const d = C.payloadLocal();
    return {
      primeira: r1 ? r1.texto : "",
      depoisDeReescrever: { texto: r2 ? r2.texto : "", correcoes: r2 ? r2.comentarios.length : -1 },
      depoisDeCorrigir: { texto: r3 ? r3.texto : "", correcoes: r3 ? r3.comentarios.length : -1 },
      naTurma: daTurma.length, corrigida: (daTurma[0] || {}).corrigida,
      nome: (daTurma[0] || {}).nome || "",
      viaja: !!(d.entregasHw && Object.keys(d.entregasHw).length)
    };
  }, { aId: fav.aId, turma: fav.turma });
  T("a entrega guarda o que ela escreveu",
    ent.primeira === "Minha tarefa", ent);
  T("ela reescrever não apaga a correção da professora",
    ent.depoisDeReescrever.texto === "Minha tarefa corrigida"
    && ent.depoisDeReescrever.correcoes === 1, ent);
  T("a professora corrigir não apaga o texto da aluna",
    ent.depoisDeCorrigir.texto === "Minha tarefa corrigida"
    && ent.depoisDeCorrigir.correcoes === 2, ent);
  T("a professora vê a entrega pelo nome da aluna",
    ent.naTurma === 1 && !!ent.nome && ent.nome !== "—", ent);
  T("e sabe que já respondeu", ent.corrigida === true, ent);
  T("a entrega vai no pacote que vai ao banco", ent.viaja, ent);

  const vazia = await pd.evaluate((c) => {
    const C = window.ISRCRM;
    C.entregarTarefa(c.aId, c.turma, "2031-06-06", { texto: "para apagar" });
    const r = C.entregarTarefa(c.aId, c.turma, "2031-06-06", { texto: "" });
    return { sumiu: r === null };
  }, { aId: fav.aId, turma: fav.turma });
  T("apagar o texto sem correção tira a entrega", vazia.sumiu, vazia);

  console.log("\n— o arquivo é conferido ANTES de subir —");
  // Esperar 20 MB subirem para receber um não no fim é tempo dela
  // jogado fora. E tipo fora da lista nem chega ao servidor: svg é
  // documento com script dentro, e não foto.
  const conf = await pd.evaluate(() => {
    const C = window.ISRCRM;
    const falso = (tipo, bytes) => ({ name: "x", type: tipo, size: bytes });
    return {
      foto: C.arquivoAceito(falso("image/jpeg", 500000)),
      pdf: C.arquivoAceito(falso("application/pdf", 900000)),
      audio: C.arquivoAceito(falso("audio/mpeg", 1000000)),
      svg: C.arquivoAceito(falso("image/svg+xml", 1000)),
      html: C.arquivoAceito(falso("text/html", 1000)),
      exe: C.arquivoAceito(falso("application/x-msdownload", 1000)),
      grande: C.arquivoAceito(falso("image/jpeg", 9000000)),
      nada: C.arquivoAceito(null),
      limite: C.ARQUIVO_LIMITE
    };
  });
  T("foto, PDF e áudio passam",
    conf.foto.ok && conf.pdf.ok && conf.audio.ok, conf);
  T("svg não é foto: é documento com script dentro, e não passa",
    conf.svg.ok === false && conf.svg.erro === "tipo_recusado", conf.svg);
  T("html e executável também não passam",
    conf.html.ok === false && conf.exe.ok === false, conf);
  T("acima de 4 MB não sobe", conf.grande.ok === false
    && conf.grande.erro === "grande_demais", conf.grande);
  T("e sem arquivo não há o que subir", conf.nada.ok === false, conf.nada);

  // A VERDADE QUANDO O ENVIO NÃO É POSSÍVEL
  //
  // Sem o armazenamento ligado no site, o arquivo não sobe. Dizer
  // "enviado" seria a pior resposta possível: ela apagaria a foto do
  // celular achando que a escola já tem.
  const semLugar = await pd.evaluate(async () => {
    const C = window.ISRCRM;
    const original = window.fetch;
    window.fetch = (u) => {
      if (/entrega-arquivo/.test(String(u))) {
        return Promise.resolve(new Response(
          JSON.stringify({ ok: false, erro: "sem_armazenamento" }),
          { status: 502, headers: { "Content-Type": "application/json" } }));
      }
      return original(u);
    };
    const file = new File([new Uint8Array(10)], "foto.jpg", { type: "image/jpeg" });
    const r = await C.subirArquivoDaTarefa(file);
    window.fetch = original;
    return r;
  });
  T("o site sem armazenamento não devolve \"enviado\"",
    semLugar.ok === false, semLugar);
  T("e diz qual é o problema", semLugar.erro === "sem_armazenamento", semLugar);

  const subiu = await pd.evaluate(async (c) => {
    const C = window.ISRCRM;
    const original = window.fetch;
    window.fetch = (u, o) => {
      if (/entrega-arquivo/.test(String(u))) {
        const corpo = JSON.parse(String((o && o.body) || "{}"));
        return Promise.resolve(new Response(JSON.stringify({ ok: true,
          url: "/.netlify/functions/entrega-arquivo?id=" + "a".repeat(32),
          nome: corpo.nome, tipo: corpo.tipo, tamanho: 10 }),
          { status: 200, headers: { "Content-Type": "application/json" } }));
      }
      return original(u, o);
    };
    const file = new File([new Uint8Array(10)], "caderno.jpg", { type: "image/jpeg" });
    const r = await C.subirArquivoDaTarefa(file);
    window.fetch = original;
    if (!r.ok) return { ok: false, r };
    const e = C.entregarTarefa(c.aId, c.turma, "2031-07-07", { arquivo: r });
    const e2 = C.entregarTarefa(c.aId, c.turma, "2031-07-07", { texto: "e o texto" });
    const e3 = C.entregarTarefa(c.aId, c.turma, "2031-07-07", { removerArquivo: r.url });
    return { ok: true, nome: (e.arquivos[0] || {}).nome,
      comTexto: { texto: e2.texto, arquivos: e2.arquivos.length },
      depoisDeRemover: { texto: e3.texto, arquivos: e3.arquivos.length } };
  }, { aId: fav.aId, turma: fav.turma });
  T("o arquivo que sobe entra na entrega",
    subiu.ok && subiu.nome === "caderno.jpg", subiu);
  T("e o texto escrito depois não apaga o arquivo",
    subiu.ok && subiu.comTexto.arquivos === 1 && subiu.comTexto.texto === "e o texto", subiu);
  T("tirar o arquivo não apaga o texto",
    subiu.ok && subiu.depoisDeRemover.arquivos === 0
    && subiu.depoisDeRemover.texto === "e o texto", subiu);

  T("nenhum erro de JavaScript na parte de dados", errosD.length === 0, errosD.slice(0, 2));
  await pd.close();

  // ── a tela da aluna ─────────────────────────────────────────
  console.log("\n— a página da turma, na tela —");
  const ctx = await P.novoContexto(b, {
    contexto: { viewport: { width: 1280, height: 1400 } }
  });
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 220)));
  await p.goto(P.endereco("ISR - Aluna v4.dc.html"));
  await p.waitForTimeout(2500);

  // a aluna, e uma gravação na aula em que ela esteve
  const semeou = await p.evaluate(() => {
    const C = window.ISRCRM;
    const a = C.getPessoas().filter((x) => x.status === "aluna" && x.turma)[0];
    localStorage.setItem("isr_aluna_id", a.id);
    // a aula dela: a que tem chamada com ela dentro
    const cham = C.chamadasAll();
    const minhas = Object.keys(cham).map((k) => cham[k])
      .filter((ch) => ch && ch.presencas && (a.id in ch.presencas) && ch.turma === a.turma)
      .sort((x, y) => (x.data < y.data ? 1 : -1));
    const ch = minhas[0] || null;
    if (ch) {
      C.setGravacaoDaAula(a.turma, ch.data,
        "https://drive.google.com/file/d/1AulaDeTeste999/view?usp=sharing", "Aula Teste");
    }
    return { aId: a.id, turma: a.turma, data: ch ? ch.data : "" };
  });
  T("há uma aula em que a aluna esteve", !!semeou.data, semeou);
  await p.reload();
  await p.waitForTimeout(3200);

  const tocar = (rotulo) => p.evaluate((r) => {
    const e = [...document.querySelectorAll("*")]
      .filter((x) => x.children.length === 0 && x.textContent.trim() === r)[0];
    if (e) { e.click(); return true; }
    return false;
  }, rotulo);

  const menu = await p.evaluate(() => {
    const t = document.body.innerText.replace(/\s+/g, " ");
    return { texto: t,
      temCaderno: /Meu caderno/.test(t), temReview: /\bReview\b/.test(t),
      temTurma: /Gravações das Aulas/.test(t) };
  });
  T("o menu tem uma porta só em estudar: a turma", menu.temTurma, menu.texto.slice(0, 300));
  T("e \"Meu caderno\" saiu do menu", !menu.temCaderno, menu.texto.slice(0, 300));

  const abriu = await tocar("Gravações das Aulas");
  await p.waitForTimeout(1600);
  T("a página da turma abre", abriu, { abriu });

  const tela = await p.evaluate(() => {
    const main = document.querySelector("main") || document.body;
    return {
      titulo: (document.querySelector("h1") || {}).textContent || "",
      iframes: [...document.querySelectorAll("iframe")].map((f) => f.getAttribute("src")),
      estrelas: [...main.querySelectorAll("*")]
        .filter((x) => x.children.length === 0 && /^[★☆]$/.test(x.textContent.trim())).length,
      texto: main.innerText.replace(/\s+/g, " ")
    };
  });
  // O título da página é o NOME DA PÁGINA, e não o da turma. O nome da
  // turma estava aqui e aparecia três vezes na mesma tela: na coluna,
  // embaixo do nome dela, e de novo no título. Ele ficou onde diz
  // alguma coisa, que é a linha embaixo do título da sessão aberta.
  T("o título da página é o nome da página",
    /Grava(ç|c)(õ|o)es das Aulas/.test(tela.titulo), tela.titulo);
  T("e o nome da turma aparece na linha da aula aberta",
    /\(A\d\)|Essentials|Basics|Speaking|Advanced|First Steps/.test(tela.texto),
    tela.texto.slice(0, 400));
  T("a gravação toca na própria página",
    tela.iframes.some((s) => /drive\.google\.com\/file\/d\/1AulaDeTeste999\/preview/.test(s || "")),
    tela.iframes);
  // O player do Drive embutido nem sempre toca: depende de o navegador
  // deixar o Google usar os cookies dele dentro de outro site. A página
  // não tem como saber, então o caminho para o Drive fica à vista.
  const botaoDrive = await p.evaluate(() => {
    const a = [...document.querySelectorAll("a")]
      .filter((x) => /Assistir no Google Drive/.test(x.textContent || ""))[0];
    return a ? { href: a.getAttribute("href"), alvo: a.getAttribute("target") } : null;
  });
  T("embaixo do vídeo do Drive há o botão de assistir no Drive",
    !!botaoDrive && /1AulaDeTeste999/.test(botaoDrive.href) && botaoDrive.alvo === "_blank", botaoDrive);
  // quando a gravação veio da pasta da turma, o botão leva à PASTA
  await p.evaluate((s) => window.ISRCRM.marcarPastaDaGravacao(s.turma, s.data,
    "https://drive.google.com/drive/folders/1PastaDaTurmaTeste"), semeou);
  await p.reload();
  await p.waitForTimeout(3200);
  await tocar("Gravações das Aulas");
  await p.waitForTimeout(900);
  const botaoPasta = await p.evaluate(() => {
    const a = [...document.querySelectorAll("a")]
      .filter((x) => /O vídeo não abriu\? Abrir a pasta da turma/.test(x.textContent || ""))[0];
    return a ? { href: a.getAttribute("href"), alvo: a.getAttribute("target") } : null;
  });
  T("com a pasta da turma guardada, o 'O vídeo não abriu?' leva à pasta",
    !!botaoPasta && /folders\/1PastaDaTurmaTeste/.test(botaoPasta.href) && botaoPasta.alvo === "_blank",
    botaoPasta);
  T("cada aula tem a sua estrela", tela.estrelas >= 2, { estrelas: tela.estrelas });
  T("a tarefa de casa tem lugar próprio na página",
    /tarefa de casa/i.test(tela.texto), tela.texto.slice(0, 600));
  T("e o campo de entregar está ali, embaixo da aula",
    /O que eu estou entregando/.test(tela.texto)
    && /Enviar para a professora/.test(tela.texto), tela.texto.slice(0, 900));
  // ── A PASTA, QUANDO A AULA NÃO TEM LINK PRÓPRIO ──────────────
  // A escola guarda todas as gravações numa pasta só. Sem o link da
  // aula, a aluna ficava sem caminho nenhum aqui — e a pasta estava do
  // outro lado do app, no início.
  const semLinkDaAula = await p.evaluate((s) => {
    const C = window.ISRCRM;
    C.setGravadasUrl("https://drive.google.com/drive/folders/PASTA_TESTE");
    // tira o link daquela aula: sobra a pasta
    C.setGravacaoDaAula(s.turma, s.data, "", "Aula Teste");
    return { pasta: C.gravadasUrl() };
  }, semeou);
  await p.reload();
  await p.waitForTimeout(3200);
  await tocar("Gravações das Aulas");
  await p.waitForTimeout(1600);
  const comPasta = await p.evaluate(() => {
    const main = document.querySelector("main") || document.body;
    return { texto: main.innerText.replace(/\s+/g, " "),
      pasta: [...main.querySelectorAll("a")]
        .filter((a) => /pasta das grava/i.test(a.textContent || ""))
        .map((a) => a.getAttribute("href")) };
  });
  T("sem o link da aula, a tela diz que a gravação não foi publicada",
    /não publicou a gravação|aparece aqui depois da aula/.test(comPasta.texto),
    comPasta.texto.slice(0, 600));
  T("e oferece a pasta onde a escola guarda as gravações",
    comPasta.pasta.length === 1
    && /drive\.google\.com\/drive\/folders\/PASTA_TESTE/.test(comPasta.pasta[0] || ""),
    comPasta);

  // devolve a gravação para as conferências seguintes
  await p.evaluate((s) => {
    window.ISRCRM.setGravacaoDaAula(s.turma, s.data,
      "https://drive.google.com/file/d/1AulaDeTeste999/view?usp=sharing", "Aula Teste");
  }, semeou);
  await p.reload();
  await p.waitForTimeout(3200);
  await tocar("Gravações das Aulas");
  await p.waitForTimeout(1600);
  const voltou = await p.evaluate(() => ({
    iframes: [...document.querySelectorAll("iframe")].map((f) => f.getAttribute("src")),
    pasta: [...document.querySelectorAll("main a")]
      .filter((a) => /pasta das grava/i.test(a.textContent || "")).length
  }));
  T("com o link de volta, a aula toca de novo",
    voltou.iframes.some((x) => /1AulaDeTeste999\/preview/.test(x || "")), voltou);
  T("e a pasta sai da aula, para não competir com o vídeo",
    voltou.pasta === 0, voltou);

  T("e o botão de anexar arquivo está ao lado do de enviar",
    /Anexar um arquivo/.test(tela.texto)
    && /Foto, PDF, áudio ou vídeo, até 4 MB/.test(tela.texto), tela.texto.slice(0, 1000));
  T("os clubes dela aparecem na mesma página",
    /os meus clubes/i.test(tela.texto), tela.texto.slice(0, 1200));
  // a escola não usa mais o cofre de palavras: o cartão de revisão saiu
  T("e o cartão de revisão não aparece mais",
    !/nada para revisar|palavras para revisar|no seu cofre|cofre está vazio/i.test(tela.texto),
    tela.texto.slice(0, 1200));

  // ── a entrega, pela tela ─────────────────────────────────────
  const enviou = await p.evaluate(() => {
    const ta = [...document.querySelectorAll("textarea")].filter((x) =>
      /tarefa aqui/.test(x.placeholder || ""))[0];
    if (!ta) return { ok: false };
    ta.value = "Fiz a receita e gravei um áudio";
    const bt = [...document.querySelectorAll("button")].filter((x) =>
      /Enviar para a professora/.test((x.textContent || "").trim()))[0];
    if (bt) bt.click();
    return { ok: !!bt };
  });
  await p.waitForTimeout(900);
  const chegou = await p.evaluate((s) => {
    const C = window.ISRCRM;
    const e = C.entregaDaTarefa(s.aId, s.turma, s.data);
    return { texto: e ? e.texto : "", recado: document.body.innerText.replace(/\s+/g, " ") };
  }, semeou);
  T("o campo de entrega estava na tela", enviou.ok, enviou);
  T("o que ela escreve chega como entrega",
    /gravei um áudio/.test(chegou.texto), chegou);
  T("e a tela confirma que a professora consegue ver",
    /Enviado/.test(chegou.recado), chegou.recado.slice(0, 400));

  // ── a correção volta para a tela dela ───────────────────────
  await p.evaluate((s) => {
    window.ISRCRM.comentarEntrega(s.aId, s.turma, s.data,
      "Muito bom. Troque \"I have did\" por \"I have done\".", "Gabi");
  }, semeou);
  await p.reload();
  await p.waitForTimeout(3200);
  await tocar("Gravações das Aulas");
  await p.waitForTimeout(1600);
  const comCorrecao = await p.evaluate(() => ({
    texto: (document.querySelector("main") || document.body).innerText.replace(/\s+/g, " ")
  }));
  T("a correção da professora aparece na aula",
    /I have done/.test(comCorrecao.texto), comCorrecao.texto.slice(0, 900));
  T("dizendo que foi a professora que escreveu",
    /O que a professora escreveu/.test(comCorrecao.texto), comCorrecao.texto.slice(0, 900));

  // O CAMPO VOLTA COM O QUE ELA JÁ ENTREGOU
  //
  // Ele nascia vazio com "Entregue em …" ao lado: para trocar uma
  // palavra ela teria de digitar tudo de novo, e enviar o campo vazio
  // apagaria a entrega.
  const campoVolta = await p.evaluate(() => {
    const ta = [...document.querySelectorAll("textarea")].filter((x) =>
      /tarefa aqui/.test(x.placeholder || ""))[0];
    return { valor: ta ? ta.value : null };
  });
  T("o campo volta com o que ela já entregou",
    /gravei um áudio/.test(campoVolta.valor || ""), campoVolta);

  // ── a estrela, pela tela ────────────────────────────────────
  const estrelou = await p.evaluate(() => {
    const main = document.querySelector("main") || document.body;
    const e = [...main.querySelectorAll("*")]
      .filter((x) => x.children.length === 0 && x.textContent.trim() === "☆")[0];
    if (!e) return { ok: false };
    e.click();
    return { ok: true };
  });
  await p.waitForTimeout(900);
  const marcadas = await p.evaluate((s) => {
    const n = Object.keys(window.ISRCRM.favoritosDaAluna(s.aId)).length;
    const main = document.querySelector("main") || document.body;
    return { n, cheias: [...main.querySelectorAll("*")]
      .filter((x) => x.children.length === 0 && x.textContent.trim() === "★").length };
  }, semeou);
  T("a estrela da tela marca a aula", estrelou.ok && marcadas.n >= 1, marcadas);
  T("e a estrela marcada aparece cheia", marcadas.cheias >= 1, marcadas);

  const filtrou = await p.evaluate(() => {
    const main = document.querySelector("main") || document.body;
    const f = [...main.querySelectorAll("*")]
      .filter((x) => x.children.length === 0 && /^marcadas$/.test(x.textContent.trim()))[0];
    if (!f) return { ok: false };
    f.click();
    return { ok: true };
  });
  await p.waitForTimeout(900);
  const soMarcadas = await p.evaluate(() => {
    const main = document.querySelector("main") || document.body;
    return { cheias: [...main.querySelectorAll("*")]
      .filter((x) => x.children.length === 0 && x.textContent.trim() === "★").length,
      vazias: [...main.querySelectorAll("*")]
        .filter((x) => x.children.length === 0 && x.textContent.trim() === "☆").length };
  });
  T("o filtro das marcadas existe", filtrou.ok, filtrou);
  T("e deixa só as marcadas",
    soMarcadas.cheias >= 1 && soMarcadas.vazias === 0, soMarcadas);

  // ── O PASSADO DELA NÃO É DA TURMA, É DELA ───────────────────
  //
  // A lista era montada a partir do PLANO DA TURMA ATUAL. Quem mudou
  // de turma, ou cuja turma foi recriada para o ciclo novo, perdia
  // tudo: as chamadas antigas estão registradas sob o nome da turma
  // antiga, nenhuma batia com a de agora, e a tela projetava as dez
  // sessões para a frente — "S1 · a vir" para quem tem aula há meses.
  //
  // É a mesma regra que as gravações já seguem: a aula é dela se ela
  // aparece na chamada.
  //
  // MAS SÓ O CICLO DE AGORA. As aulas de agosto e setembro, do ciclo
  // passado, enchiam a lista de "Aula · sem gravação" antes da sessão
  // 1. A escola quer que a aluna veja só o ciclo em que está: a aula
  // de outra turma DENTRO do ciclo (uma reposição, uma troca de turma
  // no meio dele) continua; a de antes do ciclo, não.
  console.log("\n— aula de outra turma: só a do ciclo de agora —");
  const mudou = await p.evaluate((s) => {
    const C = window.ISRCRM;
    const antiga = "Antiga Teste · MON 09:00";
    const t = C.turmasLista().filter((x) => (x.nivel + " · " + x.turma) === s.turma)[0];
    const ds = Object.values(C.datasDasSessoes(t.id, { encaixarPorOrdem: true }))
      .map((x) => x && x.data).filter(Boolean).sort();
    // dois dias depois da primeira aula do ciclo: não cai em sessão
    const d0 = new Date(ds[0] + "T12:00:00"); d0.setDate(d0.getDate() + 2);
    const dentro = d0.getFullYear() + "-" + String(d0.getMonth() + 1).padStart(2, "0") + "-" + String(d0.getDate()).padStart(2, "0");
    const pres = {}; pres[s.aId] = "presente";
    // uma aula do ciclo passado, numa turma que ela não tem mais
    C.salvarChamada(antiga, "2026-03-09", pres, "Gabi Teste", {},
      { topico: "Aula do ciclo passado", sessao: 3 });
    C.setGravacaoDaAula(antiga, "2026-03-09",
      "https://drive.google.com/file/d/1CicloPassado555/view", "Passado");
    // e uma reposição noutra turma, dentro deste ciclo
    C.salvarChamada(antiga, dentro, pres, "Gabi Teste", {},
      { topico: "Reposição noutra turma", sessao: 1 });
    C.setGravacaoDaAula(antiga, dentro,
      "https://drive.google.com/file/d/1TurmaAntiga777/view", "Antiga");
    return { antiga: antiga, dentro: dentro,
      rotulo: dentro.slice(8, 10) + "/" + dentro.slice(5, 7) };
  }, semeou);
  await p.setViewportSize({ width: 1280, height: 1400 });
  await p.reload();
  await p.waitForTimeout(3200);
  await tocar("Gravações das Aulas");
  await p.waitForTimeout(1600);
  const comPassado = await p.evaluate(() => {
    const main = document.querySelector("main") || document.body;
    // só os cartões da faixa: cada um tem a estrela dentro. Sem isso o
    // seletor pegava também a data do cabeçalho da aula aberta
    const faixa = [...main.querySelectorAll("div")]
      .filter((d) => /[★☆]/.test(d.textContent)
        && (d.textContent.match(/\d{2}\/\d{2}/g) || []).length === 1
        && d.children.length <= 3)
      .map((d) => (d.textContent.match(/(\d{2}\/\d{2})/) || [])[1])
      .filter(Boolean);
    return { datas: faixa, texto: main.innerText.replace(/\s+/g, " ") };
  });
  T("a aula do ciclo passado não entra na lista",
    comPassado.datas.indexOf("09/03") < 0, comPassado.datas.slice(0, 14));
  T("a reposição noutra turma, dentro do ciclo, entra",
    comPassado.datas.indexOf(mudou.rotulo) >= 0, { procura: mudou.rotulo, datas: comPassado.datas.slice(0, 14) });
  // As datas da turma de agora são semeadas em relação a HOJE, então
  // fixar "10/11" e "01/12" aqui fazia a suíte quebrar sozinha dois
  // dias depois de escrita. A conferência é de ORDEM: o rótulo é
  // dia/mês, sem ano, e um ciclo que atravessa o ano colocaria
  // janeiro antes de dezembro se comparado como texto. Por isso
  // janeiro e fevereiro contam como mês 13 e 14.
  const ordem = (s) => {
    const p = s.split("/"), d = parseInt(p[0], 10), m = parseInt(p[1], 10);
    return (m <= 2 ? m + 12 : m) * 100 + d;
  };
  const daTurma = comPassado.datas.map(ordem);
  T("e a lista segue a ordem das datas",
    daTurma.length >= 3 && daTurma.every((v, i) => i === 0 || v > daTurma[i - 1]),
    comPassado.datas.slice(0, 14));

  // A data deixou de ser um elemento só: a linha da lista diz "09/03 ·
  // sem gravação", porque dizer a data sem dizer o que há na aula era
  // metade da informação. O clique é na linha que contém a data.
  const abriuAntiga = await p.evaluate((m) => {
    const main = document.querySelector("main") || document.body;
    const alvo = [...main.querySelectorAll("*")]
      .filter((x) => x.children.length === 0 && x.textContent.trim().indexOf(m.rotulo) === 0)[0];
    if (!alvo) return false;
    // a linha inteira é o que abre a aula: do texto da data sobe-se
    // até encontrar quem escuta o clique
    let no = alvo;
    for (let i = 0; i < 4 && no; i++) { no.click(); no = no.parentElement; }
    return true;
  }, mudou);
  await p.waitForTimeout(1200);
  const naAntiga = await p.evaluate(() => ({
    texto: (document.querySelector("main") || document.body).innerText.replace(/\s+/g, " "),
    iframes: [...document.querySelectorAll("iframe")].map((f) => f.getAttribute("src"))
  }));
  T("a aula antiga abre", abriuAntiga, { abriuAntiga });
  T("com a gravação dela, e não a da turma de agora",
    naAntiga.iframes.some((x) => /1TurmaAntiga777\/preview/.test(x || "")), naAntiga.iframes);

  // a entrega vai para a turma DAQUELA aula, e não para a de agora
  const entregouNaAntiga = await p.evaluate((m) => {
    const ta = [...document.querySelectorAll("textarea")].filter((x) =>
      /tarefa aqui/.test(x.placeholder || ""))[0];
    if (!ta) return { ok: false };
    ta.value = "Tarefa da aula antiga";
    const bt = [...document.querySelectorAll("button")].filter((x) =>
      /Enviar para a professora/.test((x.textContent || "").trim()))[0];
    if (bt) bt.click();
    return { ok: !!bt };
  }, mudou);
  await p.waitForTimeout(900);
  const ondeFoi = await p.evaluate((d) => {
    const C = window.ISRCRM;
    const naAntiga = C.entregaDaTarefa(d.aId, d.antiga, d.dentro);
    const naAtual = C.entregaDaTarefa(d.aId, d.turma, d.dentro);
    return { antiga: naAntiga ? naAntiga.texto : "", atual: naAtual ? naAtual.texto : "" };
  }, { aId: semeou.aId, antiga: mudou.antiga, turma: semeou.turma, dentro: mudou.dentro });
  T("a entrega foi gravada na turma daquela aula",
    /aula antiga/.test(ondeFoi.antiga), ondeFoi);
  T("e não na turma de agora", ondeFoi.atual === "", ondeFoi);

  // ── no telefone, "Estudar" leva à mesma página ──────────────
  // A barra de baixo apontava para o caderno, que saiu do menu: a
  // aluna estuda no telefone, e a porta principal dela não pode levar
  // a uma tela que a lateral já não oferece.
  await p.setViewportSize({ width: 390, height: 844 });
  await p.reload();
  await p.waitForTimeout(3200);
  const noCelular = await p.evaluate(() => {
    const e = [...document.querySelectorAll("*")]
      .filter((x) => x.children.length === 0 && x.textContent.trim() === "Estudar")[0];
    if (e) e.click();
    return !!e;
  });
  await p.waitForTimeout(1600);
  const telaCel = await p.evaluate(() => ({
    texto: (document.querySelector("main") || document.body).innerText.replace(/\s+/g, " "),
    iframes: document.querySelectorAll("iframe").length
  }));
  T("no telefone existe a aba Estudar", noCelular, { noCelular });
  T("e ela leva à página da turma, não ao caderno antigo",
    /O que eu estou entregando/.test(telaCel.texto)
    && !/meu caderno/i.test(telaCel.texto), telaCel.texto.slice(0, 500));
  T("com a aula tocando também no telefone", telaCel.iframes >= 1, telaCel);

  // ── A AULA DE HOJE NÃO DEPENDE DA CHAMADA ───────────────────
  //
  // Exigir que ela apareça na chamada vale para turma ANTIGA, em que a
  // presença é o que diz que a aula foi dela. Na turma de agora ela
  // está matriculada: a aula é dela mesmo com a chamada por preencher
  // — e é esse o caso da aula que a professora acabou de abrir.
  const semChamadaAinda = await p.evaluate((s) => {
    const C = window.ISRCRM;
    // uma aula da turma DE AGORA, com chamada aberta e sem ninguém
    // marcado ainda
    C.salvarChamada(s.turma, "2027-02-15", {}, "Gabi Teste", {},
      { topico: "Aula de hoje Teste", sessao: 9 });
    return { ok: true };
  }, semeou);
  // de volta à tela larga: a conferência anterior deixou o telefone, e
  // a faixa se desenha diferente lá
  await p.setViewportSize({ width: 1280, height: 1400 });
  await p.reload();
  await p.waitForTimeout(3200);
  await tocar("Gravações das Aulas");
  await p.waitForTimeout(1600);
  const aindaAparece = await p.evaluate(() => {
    const main = document.querySelector("main") || document.body;
    return { datas: [...main.querySelectorAll("div")]
      .filter((d) => /[★☆]/.test(d.textContent)
        && (d.textContent.match(/\d{2}\/\d{2}/g) || []).length === 1
        && d.children.length <= 3)
      .map((d) => (d.textContent.match(/(\d{2}\/\d{2})/) || [])[1])
      .filter(Boolean) };
  });
  T("a aula da turma de agora fica na lista mesmo sem chamada preenchida",
    semChamadaAinda.ok && aindaAparece.datas.indexOf("15/02") >= 0,
    aindaAparece.datas.slice(0, 16));

  T("nenhum erro de JavaScript no app da aluna", erros.length === 0, erros.slice(0, 2));
  await p.close();

  // ── a professora vê a entrega ───────────────────────────────
  console.log("\n— a professora vê a entrega e responde —");
  const ctxP = await P.novoContexto(b, {
    contexto: { viewport: { width: 1280, height: 1600 } },
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] }
  });
  const pt = await ctxP.newPage();
  const errosP = []; pt.on("pageerror", (e) => errosP.push(String(e).slice(0, 220)));
  await pt.goto(P.endereco("ISR - Turma v3.dc.html"));
  await pt.waitForTimeout(3000);

  // O contexto da professora tem o armazenamento dele: a entrega
  // semeada na parte de dados não está aqui. Então semeia-se aqui — e
  // não na primeira turma da lista, porque o syllabus dela pode não ter
  // sessão nenhuma. Procura-se uma turma com sessão COM DATA e aluna.
  const semeouProf = await pt.evaluate(() => {
    const C = window.ISRCRM;
    const turmas = C.ocupacaoTurmas() || [];
    for (let i = 0; i < turmas.length; i++) {
      const u = turmas[i];
      const label = u.nivel + " · " + u.turma;
      const sess = (C.planoSessoes ? C.planoSessoes(u.id) : []) || [];
      const datas = (C.datasDasSessoes ? C.datasDasSessoes(u.id) : {}) || {};
      const aluna = (C.alunasDaTurma ? C.alunasDaTurma(label) : [])[0] || null;
      if (!aluna || !sess.length) continue;
      for (let j = 0; j < sess.length; j++) {
        const n = sess[j].n;
        const d = ((datas[n] || datas[String(n)]) || {}).data || "";
        if (!d) continue;
        C.entregarTarefa(aluna.id, label, d, { texto: "Entreguei a minha receita" });
        return { ok: true, turmaId: u.id, label, data: d,
          aluna: aluna.nome, alunaId: aluna.id, n };
      }
    }
    return { ok: false, turmas: turmas.length };
  });
  T("há turma, sessão com data e aluna para semear", semeouProf.ok, semeouProf);
  if (!semeouProf.ok) { await b.close(); fim(); return; }

  // a turma certa, já na aba do plano, e na sessão semeada
  await pt.goto(P.endereco("ISR - Turma v3.dc.html")
    + "?id=" + semeouProf.turmaId + "&sub=plano&sessao=" + semeouProf.n);
  await pt.waitForTimeout(3200);
  const noPlano = await pt.evaluate((s) => {
    // Modelo B: a lista das sessões trocou a faixa, e ?sessao=N abre
    // a sessão semeada direto como página
    const t = (document.querySelector("main") || document.body).innerText.replace(/\s+/g, " ");
    return { abriu: true, achouSessao: new RegExp("sessão " + s.n + "\\b", "i").test(t) };
  }, semeouProf);
  await pt.waitForTimeout(1800);
  const entregaNaTela = await pt.evaluate(() => {
    const t = (document.querySelector("main") || document.body).innerText.replace(/\s+/g, " ");
    const campo = [...document.querySelectorAll("input")]
      .filter((x) => /Escreva para ela/.test(x.placeholder || ""))[0];
    return { texto: t, temCampo: !!campo };
  });
  T("a sessão semeada abre como página", noPlano.achouSessao, noPlano);
  T("a professora vê a tarefa entregue",
    /Entreguei a minha receita/.test(entregaNaTela.texto),
    entregaNaTela.texto.slice(0, 900));
  T("com o nome de quem entregou",
    new RegExp(String(semeouProf.aluna || "—").split(" ")[0]).test(entregaNaTela.texto),
    entregaNaTela.texto.slice(0, 900));
  T("e dizendo que ainda não respondeu",
    /por responder/.test(entregaNaTela.texto), entregaNaTela.texto.slice(0, 900));
  T("e tem onde responder, ali mesmo", entregaNaTela.temCampo, entregaNaTela);

  const respondeu = await pt.evaluate(() => {
    const campo = [...document.querySelectorAll("input")]
      .filter((x) => /Escreva para ela/.test(x.placeholder || ""))[0];
    if (!campo) return { ok: false };
    campo.value = "Faltou o passado de to be";
    const bt = [...document.querySelectorAll("button")]
      .filter((x) => /^Enviar$/.test((x.textContent || "").trim()))[0];
    if (bt) bt.click();
    return { ok: !!bt };
  });
  await pt.waitForTimeout(1200);
  const correcaoGravada = await pt.evaluate((s) => {
    const e = window.ISRCRM.entregaDaTarefa(s.alunaId, s.label, s.data);
    return { correcoes: e ? e.comentarios.length : 0,
      texto: e ? e.texto : "",
      ultima: e && e.comentarios.length ? e.comentarios[e.comentarios.length - 1].texto : "",
      tela: (document.querySelector("main") || document.body).innerText.replace(/\s+/g, " ") };
  }, semeouProf);
  T("o botão de responder estava na tela", respondeu.ok, respondeu);
  T("a resposta da professora é gravada",
    /Faltou o passado/.test(correcaoGravada.ultima), correcaoGravada);
  T("e não apaga o que a aluna escreveu",
    correcaoGravada.texto === "Entreguei a minha receita", correcaoGravada);
  T("a tela passa a dizer que foi respondida",
    /respondida/.test(correcaoGravada.tela), correcaoGravada.tela.slice(0, 900));

  T("nenhum erro de JavaScript na tela da turma", errosP.length === 0, errosP.slice(0, 2));

  await b.close();
  fim();
})();

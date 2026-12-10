// A Biblioteca abre antes de existir, e pergunta à aluna o que falta.
//
// O QUE A PESQUISA ENCONTROU
//
// Perguntadas sobre onde clicam para rever a aula passada, as alunas
// não clicam em lugar nenhum: não encontram. A escola listou cinco
// coisas que a aluna vem procurar no portal — o link da aula, o link
// das gravações, o link dos clubes, o material para estudo
// independente e o pagamento. O material para estudo independente não
// tinha porta nenhuma: não havia o que clicar.
//
// A Biblioteca é esse material, e ela abre em janeiro de 2027. A porta
// existe desde já, em construção, porque uma porta fechada que se vê é
// melhor que uma parede: a aluna sabe que a coisa existe, sabe quando
// chega, e pode dizer o que gostaria de praticar.
//
// O QUE ESTA SUÍTE GUARDA
//
//   — a Biblioteca está na barra lateral, e a barra lateral não tem
//     mais os títulos de grupo ("estudar", "comunidade", "eu"), que
//     eram rótulos nossos e não o nome de nada que a aluna procura;
//   — o cartão da Home leva à Biblioteca;
//   — a tela não finge ter exercício, e diz quando abre;
//   — campo vazio não vira sugestão;
//   — a sugestão enviada guarda o nome, a turma e o nível DA FICHA da
//     aluna, e não o que ela digitou. Sem isso a escola lê um pedido
//     sem saber de quem é nem de que nível, que é metade do que
//     importa;
//   — a sugestão viaja no pacote que vai ao banco. Sugestão que fica
//     num aparelho só nunca chega à escola, que é o único motivo de
//     ela existir;
//   — "lida" não apaga, e apagar deixa lápide, para que a sugestão não
//     volte do outro aparelho depois de ter sido apagada aqui.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });

  // ── a parte de dados, sem tela ───────────────────────────────
  console.log("— a sugestão, no mecanismo —");
  const ctxD = await P.novoContexto(b, {
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] }
  });
  const pd = await ctxD.newPage();
  const errosD = []; pd.on("pageerror", (e) => errosD.push(String(e).slice(0, 220)));
  await pd.goto(P.endereco("ISR - Painel v3.dc.html"));
  await pd.waitForTimeout(2800);

  const dados = await pd.evaluate(() => {
    const C = window.ISRCRM;
    const a = C.getPessoas().filter((x) => x.status === "aluna" && x.turma)[0];
    const vazio = C.enviarSugestaoBiblioteca(a.id, "   ");
    const soEspaco = C.sugestoesBiblioteca().length;
    const r = C.enviarSugestaoBiblioteca(a.id, "  Exercícios de pronúncia, por favor.  ");
    const lista = C.sugestoesBiblioteca();
    const abertas = C.sugestoesBibliotecaAbertas().length;
    // o nome que ela digitaria não entra: o registro vem da ficha
    const reg = lista[0] || {};
    const marcou = C.marcarSugestaoBibliotecaLida(reg.id, "Gabi");
    const depoisDeLer = {
      total: C.sugestoesBiblioteca().length,
      abertas: C.sugestoesBibliotecaAbertas().length,
      lidaPor: (C.sugestoesBiblioteca()[0] || {}).lidaPor || ""
    };
    const noPacote = (C.payloadLocal().bibSugestoes || []).length;
    C.apagarSugestaoBiblioteca(reg.id);
    const depoisDeApagar = {
      lista: C.sugestoesBiblioteca().length,
      // a lápide continua no que viaja, senão a sugestão volta do
      // outro aparelho depois de apagada
      pacote: (C.payloadLocal().bibSugestoes || []).filter((s) => s.apagado).length
    };
    return {
      aNome: a.nome, aTurma: a.turma, aNivel: a.nivel || "",
      vazioOk: !!(vazio && vazio.ok), vazioErro: (vazio && vazio.erro) || "",
      soEspaco, ok: !!(r && r.ok), reg, abertas, marcou, depoisDeLer,
      noPacote, depoisDeApagar
    };
  });

  T("campo vazio não vira sugestão",
    dados.vazioOk === false && dados.soEspaco === 0 && !!dados.vazioErro, dados.vazioErro);
  T("a sugestão escrita é gravada", dados.ok === true, dados.reg);
  T("o texto é guardado sem os espaços das pontas",
    dados.reg.texto === "Exercícios de pronúncia, por favor.", dados.reg.texto);
  T("o nome vem da ficha da aluna, e não do que ela digitou",
    dados.reg.nome === dados.aNome, [dados.reg.nome, dados.aNome]);
  T("a turma e o nível vêm da ficha também",
    dados.reg.turma === dados.aTurma && dados.reg.nivel === dados.aNivel,
    [dados.reg.turma, dados.reg.nivel]);
  T("a sugestão nasce não lida", dados.abertas === 1, dados.abertas);
  T("marcar como lida tira dela a espera, e não da lista",
    dados.marcou === true && dados.depoisDeLer.total === 1
    && dados.depoisDeLer.abertas === 0, dados.depoisDeLer);
  T("quem leu fica registrado", dados.depoisDeLer.lidaPor === "Gabi", dados.depoisDeLer);
  T("a sugestão viaja no pacote que vai ao banco", dados.noPacote === 1, dados.noPacote);
  T("apagar tira da lista", dados.depoisDeApagar.lista === 0, dados.depoisDeApagar);
  T("e deixa lápide no que viaja, para não voltar do outro aparelho",
    dados.depoisDeApagar.pacote === 1, dados.depoisDeApagar);

  // A chave tem de estar declarada entre as chaves de dados, senão a
  // sugestão fica fora da cópia de segurança e da exportação: ela
  // sobreviveria ao sync e morreria numa restauração.
  const naCopia = await pd.evaluate(() => {
    const C = window.ISRCRM;
    const a = C.getPessoas().filter((x) => x.status === "aluna" && x.turma)[0];
    C.enviarSugestaoBiblioteca(a.id, "Conferindo a cópia de segurança.");
    const arq = JSON.parse(C.exportarTudo());
    return Object.keys(arq || {}).indexOf("isr_sugestoes_v1") >= 0;
  });
  T("a chave está declarada, então entra na cópia de segurança",
    naCopia === true, naCopia);

  T("nenhum erro de JavaScript na parte de dados", errosD.length === 0, errosD.slice(0, 2));
  await pd.close();

  // ── a tela da escola ────────────────────────────────────────
  console.log("\n— a sugestão chega à tela Dados —");
  const ctxG = await P.novoContexto(b, {
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] },
    contexto: { viewport: { width: 1280, height: 1400 } }
  });
  const pg = await ctxG.newPage();
  const errosG = []; pg.on("pageerror", (e) => errosG.push(String(e).slice(0, 220)));
  await pg.goto(P.endereco("ISR - Dados v3.dc.html"));
  await pg.waitForTimeout(2600);

  const semeou = await pg.evaluate(() => {
    const C = window.ISRCRM;
    const a = C.getPessoas().filter((x) => x.status === "aluna" && x.turma)[0];
    C.enviarSugestaoBiblioteca(a.id, "Queria textos sobre trabalho.");
    return { nome: a.nome, nivel: a.nivel || "", turma: a.turma };
  });
  await pg.reload();
  await pg.waitForTimeout(2600);

  const naTela = await pg.evaluate(() => document.body.innerText);
  T("a tela Dados mostra a seção das sugestões",
    /Sugest(õ|o)es para a Biblioteca/i.test(naTela), naTela.slice(0, 200));
  T("e mostra o texto que a aluna escreveu",
    naTela.indexOf("Queria textos sobre trabalho.") >= 0, "");
  T("com o nome da aluna ao lado",
    naTela.indexOf(semeou.nome) >= 0, semeou.nome);
  T("e com a turma dela, que é o que diz de que nível é o pedido",
    naTela.indexOf(semeou.turma) >= 0, semeou.turma);
  T("o botão de marcar como lida está na tela",
    /Marcar como lida/.test(naTela), "");
  T("nenhum erro de JavaScript na tela Dados", errosG.length === 0, errosG.slice(0, 2));
  await pg.close();

  // ── a tela da aluna ─────────────────────────────────────────
  console.log("\n— a Biblioteca, na tela da aluna —");
  const ctx = await P.novoContexto(b, {
    contexto: { viewport: { width: 1280, height: 1400 } }
  });
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 220)));
  await p.goto(P.endereco("ISR - Aluna v4.dc.html"));
  await p.waitForTimeout(2500);

  const aluna = await p.evaluate(() => {
    const C = window.ISRCRM;
    const a = C.getPessoas().filter((x) => x.status === "aluna" && x.turma)[0];
    localStorage.setItem("isr_aluna_id", a.id);
    return { id: a.id, nome: a.nome };
  });
  await p.reload();
  await p.waitForTimeout(2800);

  // ── a barra lateral é uma lista, e nada mais ──
  const lateral = await p.evaluate(() => {
    const aside = document.querySelector("aside");
    return aside ? aside.innerText : "";
  });
  T("a Biblioteca está na barra lateral", /Biblioteca/.test(lateral), lateral.slice(0, 220));
  T("a barra lateral não tem mais os títulos de grupo",
    !/\bestudar\b/i.test(lateral) && !/\bcomunidade\b/i.test(lateral)
    && !/^\s*eu\s*$/im.test(lateral), lateral.slice(0, 260));
  T("e continua tendo a aula, os clubes e a conta",
    /Gravações das Aulas/.test(lateral) && /Clubes/.test(lateral) && /Conta/.test(lateral),
    lateral.slice(0, 260));

  // ── o cartão da Home leva à Biblioteca ──
  const temCartao = await p.evaluate(() => {
    const alvo = [...document.querySelectorAll("section")]
      .filter((s) => /biblioteca/i.test(s.innerText))[0];
    if (!alvo) return false;
    alvo.click();
    return true;
  });
  T("a Home tem um quadro da Biblioteca, e ele abre a tela", temCartao === true, temCartao);
  await p.waitForTimeout(900);

  const tela = await p.evaluate(() => (document.querySelector("main") || document.body).innerText);
  T("a tela diz que a Biblioteca está em construção",
    /em constru(ç|c)(ã|a)o/i.test(tela), tela.slice(0, 300));
  T("e diz quando abre", /janeiro de 2027/.test(tela), tela.slice(0, 400));
  // A lista dos tipos de exercício saiu da tela a pedido da escola: a
  // aluna não precisa da ementa para entender que a porta existe. O
  // que a tela tem de dizer é para que a Biblioteca serve.
  T("e diz para que a Biblioteca serve",
    /estudar de forma independente/i.test(tela), tela.slice(0, 500));
  T("não há exercício de mentira na tela",
    !/Come(ç|c)ar/i.test(tela) && !/Refazer/i.test(tela), tela.slice(0, 400));

  // ── a sugestão, pela tela ──
  const vazio = await p.evaluate(() => {
    const ta = [...document.querySelectorAll("textarea")]
      .filter((t) => t.offsetParent !== null)[0];
    if (!ta) return { achou: false };
    const bt = [...document.querySelectorAll("button")]
      .filter((x) => x.offsetParent !== null && x.innerText.trim() === "Enviar")[0];
    if (!bt) return { achou: false };
    bt.click();
    return { achou: true };
  });
  T("o campo e o botão Enviar estão na tela", vazio.achou === true, vazio);
  await p.waitForTimeout(500);
  const aviso = await p.evaluate(() => (document.querySelector("main") || document.body).innerText);
  T("enviar vazio não diz que recebeu",
    !/Sugest(ã|a)o recebida/i.test(aviso), aviso.slice(0, 300));
  T("e avisa que falta escrever", /Escreva a sua sugest(ã|a)o/i.test(aviso), aviso.slice(0, 300));

  await p.evaluate(() => {
    const ta = [...document.querySelectorAll("textarea")]
      .filter((t) => t.offsetParent !== null)[0];
    ta.value = "Gostaria de mais listening com sotaque britânico.";
    const bt = [...document.querySelectorAll("button")]
      .filter((x) => x.offsetParent !== null && x.innerText.trim() === "Enviar")[0];
    bt.click();
  });
  await p.waitForTimeout(700);

  const depois = await p.evaluate(() => {
    const C = window.ISRCRM;
    const l = C.sugestoesBiblioteca();
    return {
      texto: (document.querySelector("main") || document.body).innerText,
      quantas: l.length,
      ultima: l[0] || {}
    };
  });
  T("a confirmação é a que a escola escreveu",
    depois.texto.indexOf("Sugestão recebida! Obrigada por contribuir!") >= 0,
    depois.texto.slice(0, 300));
  T("a sugestão foi gravada com o nome da aluna da ficha",
    depois.ultima.nome === aluna.nome
    && depois.ultima.texto === "Gostaria de mais listening com sotaque britânico.",
    depois.ultima);
  T("e o campo sai da tela, para ela não enviar duas vezes sem querer",
    !/Por exemplo: exerc(í|i)cios de pron(ú|u)ncia/i.test(depois.texto), "");

  const outra = await p.evaluate(() => {
    const bt = [...document.querySelectorAll("button")]
      .filter((x) => x.offsetParent !== null && /Enviar outra/.test(x.innerText))[0];
    if (!bt) return false;
    bt.click();
    return true;
  });
  T("e há como enviar outra", outra === true, outra);
  await p.waitForTimeout(500);
  const voltou = await p.evaluate(() => [...document.querySelectorAll("textarea")]
    .filter((t) => t.offsetParent !== null).length);
  T("o campo volta vazio para a segunda sugestão", voltou === 1, voltou);

  // ── no telefone, a Biblioteca também se alcança ──
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(700);
  const noCelular = await p.evaluate(() => {
    const txt = document.body.innerText;
    const larg = document.documentElement.scrollWidth <= window.innerWidth + 1;
    return { temEstudar: /Estudar/.test(txt), semRolagem: larg,
      pilulas: [...document.querySelectorAll("div")]
        .filter((d) => d.innerText.trim() === "Biblioteca").length };
  });
  T("no telefone a barra de baixo continua lá", noCelular.temEstudar === true, noCelular);
  T("e a Biblioteca é uma das pílulas de estudar", noCelular.pilulas > 0, noCelular);
  T("a tela não rola para o lado no telefone", noCelular.semRolagem === true, noCelular);

  T("nenhum erro de JavaScript na tela da aluna", erros.length === 0, erros.slice(0, 2));

  await b.close();
  fim();
})();

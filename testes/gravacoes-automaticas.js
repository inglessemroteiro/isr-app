// As gravações entram sozinhas, a partir da pasta geral do Drive.
//
// O QUE A ESCOLA PEDIU
//
// Cada turma já tem uma pasta no Drive, e todas moram juntas na pasta
// "Google Meet". Colar o endereço de cada pasta, turma por turma, toda
// semana, era trabalho manual; e a tela de Gravações listava turmas que
// a escola não dá mais, enchendo a conta de aulas "sem gravação".
//
// O QUE ESTA SUÍTE GUARDA
//
//   — a pasta se casa com a turma pelo dia e pelo horário de Brasília
//     no nome, mesmo com o nome da pasta diferente do da turma;
//   — clube, aula particular e nivelamento não viram turma;
//   — abrir a tela publica as gravações novas de todas as turmas, sem
//     colar nada, e o servidor recebe a sessão da pessoa;
//   — arquivo de outro ciclo, antes da primeira aula, não empurra as
//     gravações uma aula para a frente;
//   — o que já tem gravação não é trocado, e abrir de novo não publica
//     nada repetido;
//   — a lista mostra só as turmas que têm pasta, e dá para ver todas;
//   — o botão manual também manda a sessão.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const ctx = await P.novoContexto(b, {
    contexto: { viewport: { width: 1280, height: 1000 } },
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] }
  });
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));

  // o Drive de mentira: é montado a partir das turmas da própria página
  let pastasFalsas = [];
  const pedidos = [];
  await p.route("**/.netlify/functions/gravacoes-da-pasta**", async (rota) => {
    const req = rota.request();
    pedidos.push({ url: req.url(), auth: req.headers()["authorization"] || "" });
    if (/[?&]raiz=/.test(req.url())) {
      return rota.fulfill({ status: 200, contentType: "application/json",
        body: JSON.stringify({ ok: true, pastas: pastasFalsas }) });
    }
    return rota.fulfill({ status: 200, contentType: "application/json",
      body: JSON.stringify({ ok: true, arquivos: [] }) });
  });

  // primeiro uma página qualquer, para montar o Drive com as turmas
  await p.goto(P.endereco("ISR - Painel v3.dc.html"));
  await p.waitForTimeout(2500);

  console.log("— a pasta se casa com a turma pelo dia e horário —");
  const prep = await p.evaluate(() => {
    const C = window.ISRCRM;
    const isoDe = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const hoje = isoDe(new Date());
    // o exemplo traz o ciclo começando agora; a suíte cola um
    // calendário que começou cinco semanas atrás
    const seg = new Date(); seg.setDate(seg.getDate() - 35 - ((seg.getDay() + 6) % 7));
    const linhas = [];
    for (let n = 1; n <= 10; n++) {
      const ini = new Date(seg); ini.setDate(seg.getDate() + 7 * (n - 1));
      const fim = new Date(ini); fim.setDate(ini.getDate() + 4);
      linhas.push({ n, ini: isoDe(ini), fim: isoDe(fim) });
    }
    C.definirCalendarioDoCiclo(linhas, {});
    // duas turmas com pelo menos duas aulas já dadas
    const turmas = C.turmasAtivas().filter((t) => {
      const d = C.datasDasSessoes(t.id);
      return [1, 2].every((n) => d[n] && d[n].data && d[n].data <= hoje);
    }).slice(0, 2);
    const nomeDaPasta = (t, sufixo) => {
      const dia = /\b(MON|TUE|WED|THU|FRI|SAT|SUN)\b/i.exec(t.turma)[1];
      const hora = /(\d{1,2})\s*h\s*BR/i.exec(t.turma)[1];
      const nivel = (/\b(A0|A1|A2|B1|B2|C1)\b/.exec(t.nivel) || [""])[0];
      // nome no formato do Meet, diferente do nome da turma no sistema
      return "Group (" + nivel + ") " + dia + " " + hora + "h BR| 99h NL Group Session" + (sufixo || "");
    };
    const iguais = turmas.map((t) => ({
      label: t.nivel + " · " + t.turma,
      achou: C.turmaDaPastaDoDrive(nomeDaPasta(t))
    }));
    const datas = turmas.map((t) => C.datasDasSessoes(t.id));
    return {
      turmas: turmas.map((t, i) => ({ label: t.nivel + " · " + t.turma,
        pasta: nomeDaPasta(t), d1: datas[i][1].data, d2: datas[i][2].data })),
      iguais,
      clube: C.turmaDaPastaDoDrive("CLUB Book Club - T. Gabriela (recurring)"),
      particular: C.turmaDaPastaDoDrive("Graça - English Lessons (recurring)"),
      semTurma: C.turmaDaPastaDoDrive("Basic (A1) SUN 3h BR| 7h NL Group Session"),
      // a turma presencial só tem o horário da Holanda no nome
      presencial: C.turmaDaPastaDoDrive("Speaking Group (B1) MON 9h NL | 5h BR (recurring)"),
      presencialEsperada: (C.turmasAtivas().filter((t) => /MON 9h NL/.test(t.turma))
        .map((t) => t.nivel + " · " + t.turma)[0]) || ""
    };
  });
  T("há duas turmas com aulas já dadas para a suíte", prep.turmas.length === 2, prep.turmas);
  T("o nome da pasta do Meet acha a turma certa",
    prep.iguais.length === 2 && prep.iguais.every((x) => x.achou === x.label), prep.iguais);
  T("clube e aula particular não viram turma", prep.clube === "" && prep.particular === "", prep);
  T("pasta de um horário sem turma não acha nada", prep.semTurma === "", prep.semTurma);
  T("turma só com o horário da Holanda acha a pasta pelo horário NL",
    !prep.presencialEsperada || prep.presencial === prep.presencialEsperada,
    { achou: prep.presencial, esperada: prep.presencialEsperada });

  const [A, B] = prep.turmas;
  const arq = (id, data) => ({ id, nome: "Turma - " + data.replace(/-/g, "/") + " 09:00 – Recording",
    link: "https://drive.google.com/file/d/" + id + "/view" });
  const menos = (iso, dias) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() - dias); return d.toISOString().slice(0, 10); };
  pastasFalsas = [
    { id: "pA", nome: A.pasta, arquivos: [
      arq("1A_velho", menos(A.d1, 60)),      // outro ciclo: não entra
      arq("1A_aula2", A.d2), arq("1A_aula1", A.d1) ] },
    { id: "pB", nome: B.pasta, arquivos: [ arq("1B_aula1", B.d1) ] },
    { id: "pC", nome: "CLUB Book Club - T. Gabriela (recurring)", arquivos: [ arq("1Clube", A.d1) ] },
    { id: "pD", nome: "Basic (A1) SUN 3h BR| 7h NL Group Session", arquivos: [] }
  ];
  // a aula 1 da turma B já tinha gravação colada à mão; na aula 1 da
  // turma A alguém colou o endereço da PASTA, que não é gravação
  await p.evaluate(({ A, B }) => {
    window.ISRCRM.setGravacaoDaAula(B.label, B.d1,
      "https://drive.google.com/file/d/1ColadaAMao/view", "Aula");
    window.ISRCRM.setGravacaoDaAula(A.label, A.d1,
      "https://drive.google.com/drive/u/0/folders/1PastaColadaAAAAAA", "Aula");
  }, { A, B });

  console.log("\n— abrir a tela publica sozinho —");
  await p.goto(P.endereco("ISR - Gravacoes v3.dc.html"));
  await p.waitForTimeout(3000);
  const tela = await p.evaluate(() => document.body.innerText);
  const raiz = pedidos.filter((x) => /raiz=/.test(x.url));
  T("a tela pediu a pasta geral ao abrir", raiz.length === 1, pedidos.map((x) => x.url));
  T("e mandou a sessão da pessoa", raiz.length === 1 && /^Bearer .+/.test(raiz[0].auth), raiz[0] && raiz[0].auth.slice(0, 20));
  T("o recado diz quantas foram publicadas", /2 gravações novas publicadas agora/.test(tela), (tela.match(/.*publicad.*agora.*/) || [""])[0]);
  T("e quantas turmas têm pasta", /2 turmas com pasta/.test(tela), "");
  T("a pasta sem turma aparece no aviso", /Pastas sem turma ativa.*SUN 3h BR/.test(tela), "");
  T("o clube não aparece como pasta sem turma", !/Pastas sem turma ativa.*CLUB/.test(tela), "");

  const gravadas = await p.evaluate(({ A, B }) => {
    const C = window.ISRCRM;
    const g = (l, d) => ((C.gravacaoDaAula(l, d) || {}).link || "");
    return { a1: g(A.label, A.d1), a2: g(A.label, A.d2), b1: g(B.label, B.d1) };
  }, { A, B });
  T("o endereço da pasta colado na aula 1 foi trocado pelo vídeo",
    !/folders/.test(gravadas.a1), gravadas);
  T("a aula 1 recebeu a gravação mais antiga do ciclo, e não a de outro ciclo",
    /1A_aula1/.test(gravadas.a1), gravadas);
  T("a aula 2 recebeu a segunda", /1A_aula2/.test(gravadas.a2), gravadas);
  T("o que estava colado à mão não foi trocado", /1ColadaAMao/.test(gravadas.b1), gravadas);
  const pastas = await p.evaluate(({ A, B }) => {
    const C = window.ISRCRM;
    const g = (l, d) => ((C.gravacaoDaAula(l, d) || {}).pasta || "");
    return { a1: g(A.label, A.d1), a2: g(A.label, A.d2), b1: g(B.label, B.d1) };
  }, { A, B });
  T("cada gravação guarda a pasta da turma, para o 'O vídeo não abriu?'",
    pastas.a1 === "https://drive.google.com/drive/folders/pA"
      && pastas.a2 === "https://drive.google.com/drive/folders/pA", pastas);
  T("até a aula com link colado à mão ganha a pasta da turma",
    pastas.b1 === "https://drive.google.com/drive/folders/pB", pastas);

  console.log("\n— a lista mostra só as turmas com pasta —");
  const labels = async () => p.evaluate(() => [...document.querySelectorAll("main section.isr-cartao")].pop()
    .innerText.split("\n").filter((l) => / · /.test(l) && !/aluna/.test(l)));
  // "Todas" para ver as publicadas também
  await p.click("button:has-text('Todas ·')");
  await p.waitForTimeout(300);
  const so = await labels();
  T("só aparecem as turmas que têm pasta",
    so.length > 0 && so.every((l) => l === A.label || l === B.label), so.slice(0, 6));
  const botaoTodas = await p.$("button:has-text('ver todas')");
  T("há como ver todas as turmas", !!botaoTodas, "");
  if (botaoTodas) { await botaoTodas.click(); await p.waitForTimeout(300); }
  const todas = await p.evaluate(() => /Todas · (\d+)/.exec(document.body.innerText));
  T("ver todas mostra mais aulas", todas && Number(todas[1]) > so.length, todas && todas[1]);

  console.log("\n— abrir de novo não repete —");
  await p.click("button:has-text('Conferir agora')");
  await p.waitForTimeout(800);
  const de2 = await p.evaluate(() => document.body.innerText);
  T("conferir de novo não publica nada repetido", /Nenhuma gravação nova/.test(de2), (de2.match(/Nenhuma.*|.*publicad.*agora.*/) || [""])[0]);

  console.log("\n— a gravação que foi para o YouTube troca o link do Drive —");
  // o banco central passa a responder o arquivo com o link do YouTube
  pastasFalsas[0].arquivos = pastasFalsas[0].arquivos.map((a) => a.id === "1A_aula1"
    ? Object.assign({}, a, { drive: a.link, youtube: "AbCdEfGhIjK",
        link: "https://www.youtube.com/watch?v=AbCdEfGhIjK" })
    : a);
  pastasFalsas[1].arquivos = [Object.assign({}, pastasFalsas[1].arquivos[0], {
    youtube: "ZzZzZzZzZzZ", link: "https://www.youtube.com/watch?v=ZzZzZzZzZzZ" })];
  await p.click("button:has-text('Conferir agora')");
  await p.waitForTimeout(800);
  const yt = await p.evaluate(({ A, B }) => {
    const C = window.ISRCRM;
    const g = (l, d) => ((C.gravacaoDaAula(l, d) || {}).link || "");
    return { a1: g(A.label, A.d1), a2: g(A.label, A.d2), b1: g(B.label, B.d1),
      servico: (C.videoIncorporado(g(A.label, A.d1)) || {}).servico || "" };
  }, { A, B });
  T("a aula 1, que tinha o link do Drive do mesmo arquivo, ganhou o do YouTube",
    /youtube\.com\/watch\?v=AbCdEfGhIjK/.test(yt.a1), yt);
  T("e a aluna vê o player do YouTube", yt.servico === "YouTube", yt);
  T("a aula 2, que ainda não foi para o YouTube, segue com o Drive", /1A_aula2/.test(yt.a2), yt);
  T("o vídeo colado à mão em outra aula não é trocado pelo YouTube", /1ColadaAMao/.test(yt.b1), yt);

  console.log("\n— trocar o link à mão aceita o YouTube —");
  // volta para só as turmas com pasta, que são as que têm gravação
  const soComPasta = await p.$("text=ver só as com pasta no Drive");
  if (soComPasta) { await soComPasta.click(); await p.waitForTimeout(300); }
  await p.click("button:has-text('Publicadas ·')");
  await p.waitForTimeout(300);
  const trocar = await p.$("button:has-text('trocar link')");
  T("há o botão de trocar link numa aula publicada", !!trocar, "");
  if (trocar) {
    await trocar.click(); await p.waitForTimeout(300);
    const campo = "input[placeholder='Colar link do Drive ou do YouTube…']";
    await p.fill(campo, "https://exemplo.com/nao-e-video");
    await p.click("button:has-text('Salvar')"); await p.waitForTimeout(300);
    const recusa = await p.evaluate(() => /não é do Google Drive nem do YouTube/.test(document.body.innerText));
    T("link que não é vídeo continua recusado", recusa, "");
    await p.fill(campo, "https://www.youtube.com/watch?v=QwErTyUiOpA");
    await p.click("button:has-text('Salvar')"); await p.waitForTimeout(400);
    const depois = await p.evaluate(() => ({
      recusa: /não é do Google Drive/.test(document.body.innerText),
      salvo: window.ISRCRM.gravacoesLista
        ? window.ISRCRM.gravacoesLista().some((g) => /QwErTyUiOpA/.test(g.link || ""))
        : /QwErTyUiOpA/.test(document.body.innerText)
    }));
    T("o link do YouTube é aceito e salvo", !depois.recusa && depois.salvo, depois);
  }

  console.log("\n— duas gravações da mesma aula: vale a mais recente —");
  const dupla = await p.evaluate(() => {
    const C = window.ISRCRM;
    const K = "isr_gravacoes_v1";
    const l = JSON.parse(localStorage.getItem(K) || "[]");
    // a nova (YouTube) vem ANTES na lista, a velha (Drive) depois, e
    // depois o contrário: nos dois casos tem de valer a mais recente
    const nova = { id: "grDupNova", tipo: "turma", turma: "Turma Dupla", data: "2026-10-26",
      link: "https://www.youtube.com/watch?v=NoVaNoVaNoV", _v: 2000 };
    const velha = { id: "grDupVelha", tipo: "turma", turma: "Turma Dupla", data: "2026-10-26",
      link: "https://drive.google.com/file/d/1VelhaDoDriveAAAAAAAA/view", _v: 1000 };
    localStorage.setItem(K, JSON.stringify(l.concat([velha, nova])));
    const a = (C.gravacaoDaAula("Turma Dupla", "2026-10-26") || {}).link;
    localStorage.setItem(K, JSON.stringify(l.concat([nova, velha])));
    const b = (C.gravacaoDaAula("Turma Dupla", "2026-10-26") || {}).link;
    localStorage.setItem(K, JSON.stringify(l));
    return { a, b };
  });
  T("com a velha antes na lista, vale a nova", /NoVaNoVaNoV/.test(dupla.a || ""), dupla);
  T("com a nova antes na lista, também vale a nova", /NoVaNoVaNoV/.test(dupla.b || ""), dupla);

  console.log("\n— o botão manual também manda a sessão —");
  await p.click("button:has-text('colar a pasta de uma turma à mão')");
  await p.waitForTimeout(200);
  await p.fill("input[placeholder^='https://drive.google.com/drive/folders']", "https://drive.google.com/drive/folders/1PastaManualAAAAAAAA");
  await p.click("button:has-text('Procurar as gravações')");
  await p.waitForTimeout(600);
  const manual = pedidos.filter((x) => /[?&]pasta=/.test(x.url));
  T("a busca manual mandou a sessão", manual.length === 1 && /^Bearer .+/.test(manual[0].auth), manual.map((x) => x.auth.slice(0, 12)));

  console.log("\n— sem a chave do Google, o recado diz o porquê —");
  await p.unroute("**/.netlify/functions/gravacoes-da-pasta**");
  await p.route("**/.netlify/functions/gravacoes-da-pasta**", (rota) => rota.fulfill({ status: 503,
    contentType: "application/json",
    body: JSON.stringify({ ok: false, erro: "A chave do Google não está configurada." }) }));
  await p.click("button:has-text('Conferir agora')");
  await p.waitForTimeout(800);
  const semChave = await p.evaluate(() => document.body.innerText);
  T("o aviso da chave aparece", /A chave do Google não está configurada/.test(semChave), "");

  T("nenhum erro na página", erros.length === 0, erros);
  await b.close();
  fim();
})();

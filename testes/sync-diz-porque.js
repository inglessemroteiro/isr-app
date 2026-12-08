// Quando a sincronização falha, a tela diz por quê.
//
// O SINTOMA: "falha ao sincronizar" e mais nada.
//
// O selo da barra mostrava três palavras para causas completamente
// diferentes — endereço não configurado, Apps Script fora do ar,
// gravação recusada pela chave do sistema. Quem lê esse aviso é quem
// administra a escola, e sem o motivo não há o que fazer a não ser
// tentar de novo e esperar.
//
// Pior: o erro era engolido no .catch, então nem o console guardava
// a razão. A informação não existia em lugar nenhum.
//
// O que esta suíte guarda:
//   — o estado da sincronização grava a etapa (ler ou gravar), o
//     motivo e o detalhe;
//   — cada motivo vira uma frase que diz o que conferir;
//   — gravação recusada com 200 e { ok: false } é FALHA, não
//     sucesso: tratá-la como sucesso marcava "sincronizado" sem
//     nada ter sido gravado;
//   — e o teste de conexão separa "não lê" de "lê mas não grava".
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const erros = [];
  const ctx = await P.novoContexto(b, {
    contexto: { viewport: { width: 1280, height: 1200 } },
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] }
  });
  const p = await ctx.newPage();
  p.on("pageerror", e => erros.push(String(e).slice(0, 220)));
  await p.goto(P.endereco("ISR - Central v3.dc.html"));
  await p.waitForTimeout(2800);

  // o exemplo tem de sair do caminho: com ele ligado nada sai do
  // aparelho, de propósito, e não é disso que esta suíte trata
  // O modo vai como texto: função não atravessa para dentro da página.
  // "fora" = o Apps Script não responde; "recusa" = lê mas recusa a
  // gravação com 200 e ok:false; "ok" = os dois caminhos de pé.
  const preparar = async (modo) => p.evaluate((m) => {
    const C = window.ISRCRM;
    localStorage.removeItem("isr_exemplo_v1");
    C.setBackendUrl("https://script.teste.local/macros/s/abc/exec");
    window.__original = window.__original || window.fetch;
    const json = (o, st) => Promise.resolve(new Response(JSON.stringify(o),
      { status: st || 200, headers: { "Content-Type": "application/json" } }));
    const lido = { ok: true, data: { pessoas: [], atualizadoEm: "2026-11-13T10:00:00.000Z" } };
    // A função do site RELAIA o que o Apps Script responde, com o
    // cabeçalho que diz se ela mandou a chave. Ela respondia 401 aqui,
    // e 401 é outra coisa — é sessão vencida, e o motivo passou a ser
    // esse. Para falar da CHAVE, o caminho tem de estar de pé.
    const relaia = (o, hs) => Promise.resolve(new Response(JSON.stringify(o),
      { status: 200,
        headers: Object.assign({ "Content-Type": "application/json" }, hs || {}) }));
    window.fetch = (u, o) => {
      const url = String(u);
      const corpo = String((o && o.body) || "");
      if (/netlify\/functions\/base/.test(url)) {
        if (m === "fora") return Promise.reject(new TypeError("Failed to fetch"));
        if (m === "recusa" && /sistemaSave/.test(corpo)) {
          return relaia({ ok: false, error: "chave do sistema ausente ou inválida" },
            { "x-isr-chave": "sim" });
        }
        return relaia(lido, { "x-isr-chave": "sim" });
      }
      if (/script\.teste\.local/.test(url)) {
        if (m === "fora") return Promise.reject(new TypeError("Failed to fetch"));
        if (m === "recusa" && /sistemaSave/.test(corpo)) {
          return json({ ok: false, error: "chave do sistema ausente ou inválida" });
        }
        return json(lido);
      }
      return window.__original(u, o);
    };
  }, modo);

  console.log("— o Apps Script fora do ar —");
  await preparar("fora");
  const fora = await p.evaluate(async () => {
    const C = window.ISRCRM;
    C.enviarSync();
    await new Promise(r => setTimeout(r, 900));
    return { estado: C.syncEstado(), diag: C.syncDiagnostico() };
  });
  T("o estado fica em erro", fora.estado.status === "erro", fora.estado);
  T("e grava o motivo", fora.estado.motivo === "base_fora", fora.estado);
  T("dizendo em que etapa parou", fora.diag.etapa === "ao ler", fora.diag);
  T("a frase manda conferir o endereço e a implantação",
    /\/exec/.test(fora.diag.recado) && /implantação/.test(fora.diag.recado),
    fora.diag.recado);
  T("e o detalhe guarda o que o navegador disse",
    /Failed to fetch/.test(fora.diag.detalhe || ""), fora.diag.detalhe);

  console.log("\n— lê, mas a gravação é recusada —");
  // Esta é a falha perigosa: 200 com ok:false. Era tratada como
  // sucesso, e a tela dizia "sincronizado" sem nada ter sido gravado.
  await preparar("recusa");
  const recusou = await p.evaluate(async () => {
    const C = window.ISRCRM;
    C.enviarSync();
    await new Promise(r => setTimeout(r, 900));
    return { estado: C.syncEstado(), diag: C.syncDiagnostico() };
  });
  T("recusa com 200 não vira \"sincronizado\"",
    recusou.estado.status === "erro", recusou.estado);
  T("a etapa é a gravação", recusou.diag.etapa === "ao gravar", recusou.diag);
  // A recusa de chave tem motivo próprio. Era "base_recusou", que é a
  // recusa genérica, e a frase na tela não dizia onde mexer: a chave
  // tem de estar igual no Apps Script e no Netlify, e com ela só de um
  // lado nenhum aparelho sincroniza.
  T("o motivo é a chave, e não uma recusa qualquer",
    recusou.estado.motivo === "chave_invalida", recusou.estado);
  T("a frase diz onde a chave se configura, nos dois lados",
    /Propriedades do script/.test(recusou.diag.recado)
    && /Environment variables/.test(recusou.diag.recado), recusou.diag.recado);
  T("e a frase fala da chave do sistema",
    /chave do sistema/.test(recusou.diag.recado), recusou.diag.recado);
  T("com o que o banco respondeu junto",
    /chave do sistema ausente/.test(recusou.diag.detalhe || ""), recusou.diag.detalhe);

  // ── POR QUAL CAMINHO A RESPOSTA VEIO ──────────────────────────
  // Chave errada no Netlify e função do site fora do ar davam a MESMA
  // frase na tela, e são coisas diferentes de consertar. Aqui a função
  // responde 401 e o pedido cai no caminho direto: o detalhe tem de
  // dizer isso, porque o navegador não tem a chave e nem pode ter.
  // Aqui o caminho está de pé: a função respondeu e MANDOU a chave.
  // Então a recusa é de verdade sobre a chave, e o aviso diz qual das
  // duas causas é — as duas existem e são diferentes.
  T("o aviso diz que as duas chaves são diferentes",
    /são DIFERENTES/.test(recusou.estado.comoResolver || ""), recusou.estado.comoResolver);
  T("mandando conferir sem espaço e sem aspas",
    /aspas/.test(recusou.estado.comoResolver || ""), recusou.estado.comoResolver);
  const via = await p.evaluate(() => window.ISRCRM.viaDaBase());
  T("o caminho usado fica registrado", via.via === "funcao", via);
  T("e que a função mandou a chave", via.chave === "sim", via);

  // ── CAUSA, E NÃO CONSEQUÊNCIA ─────────────────────────────────
  //
  // A entrada na gestão e a sessão do Netlify Identity são duas coisas
  // e elas se separam: o app continua aberto com o nome da pessoa, o
  // token vence, a função do site responde 401, o pedido cai no
  // caminho direto e o Apps Script recusa por falta de chave.
  //
  // A tela dizia "chave do sistema" — que é consequência. A chave está
  // certa; ela nem chegou a ser usada. Quem decide o motivo é o
  // CAMINHO, e não o texto da última recusa.
  console.log("\n— sessão vencida não é problema de chave —");
  const semSessao = await p.evaluate(async () => {
    const C = window.ISRCRM;
    const json = (o, st) => Promise.resolve(new Response(JSON.stringify(o),
      { status: st || 200, headers: { "Content-Type": "application/json" } }));
    window.fetch = (u, o) => {
      // a função não reconhece a sessão
      if (/netlify\/functions\/base/.test(String(u))) {
        return json({ ok: false, erro: "entre na gestão para falar com a base" }, 401);
      }
      // e o Apps Script, alcançado direto, recusa por chave
      if (/script\.teste\.local/.test(String(u))) {
        return json({ ok: false, error: "chave do sistema ausente ou inválida" });
      }
      return window.__original(u, o);
    };
    C.enviarSync();
    await new Promise((r) => setTimeout(r, 900));
    return { estado: C.syncEstado(), diag: C.syncDiagnostico(), via: C.viaDaBase() };
  });
  T("o motivo é a sessão, e não a chave",
    semSessao.estado.motivo === "sem_sessao", semSessao.estado);
  T("e a conta existe: o que venceu foi a sessão",
    /entrada no site expirou/.test(semSessao.diag.recado || ""), semSessao.diag.recado);
  T("a frase fala da entrada no site, não de ISR_BASE_CHAVE",
    /entrada no site expirou/.test(semSessao.diag.recado || ""), semSessao.diag.recado);
  T("e diz, com todas as letras, que não é a chave",
    /não é a chave do sistema/i.test(semSessao.diag.recado || ""), semSessao.diag.recado);
  T("dizendo que o que está salvo não se perde",
    /salvas neste aparelho/.test(semSessao.diag.recado || ""), semSessao.diag.recado);
  T("o diagnóstico leva o motivo para a tela",
    semSessao.diag.motivo === "sem_sessao", semSessao.diag);

  const saida = await p.evaluate(() => {
    const selo = document.getElementById("isr-shell-sync");
    if (selo) selo.click();
    const bt = document.getElementById("isr-shell-entrar-de-novo");
    return { tem: !!bt, texto: bt ? bt.textContent.trim() : "" };
  });
  await p.waitForTimeout(400);
  T("o selo oferece a saída: entrar de novo", saida.tem, saida);

  // ── ENTROU SEM SENHA: OUTRA COISA, OUTRA FRASE ────────────────
  //
  // O portão tem uma entrada que se abre quando o site não tem conta
  // para aquele e-mail: a pessoa entra sem senha e o aparelho fica com
  // a sessão da escola, mas SEM token. Toda chamada responde 401, e
  // responde para sempre. "Entre de novo" mandava essa pessoa repetir
  // exatamente o que a deixou assim.
  console.log("\n— aparelho que entrou sem senha —");
  const semConta = await p.evaluate(async () => {
    const C = window.ISRCRM;
    // o estado de quem passou pela porta de transição: sessão da
    // escola sem token nenhum
    localStorage.removeItem("isr_gestao_token");
    const json = (o, st) => Promise.resolve(new Response(JSON.stringify(o),
      { status: st || 200, headers: { "Content-Type": "application/json" } }));
    window.fetch = (u, o) => {
      if (/netlify\/functions\/base/.test(String(u))) {
        return json({ ok: false, erro: "entre na gestão para falar com a base" }, 401);
      }
      if (/script\.teste\.local/.test(String(u))) {
        return json({ ok: false, error: "chave do sistema ausente ou inválida" });
      }
      return window.__original(u, o);
    };
    C.enviarSync();
    await new Promise((r) => setTimeout(r, 900));
    return { estado: C.syncEstado(), diag: C.syncDiagnostico() };
  });
  T("sem token guardado, o motivo é a falta de conta",
    semConta.estado.motivo === "sem_conta", semConta.estado);
  T("a frase diz que o aparelho entrou sem senha",
    /entrou sem senha/.test(semConta.diag.recado || ""), semConta.diag.recado);
  T("e explica por que a chave correta não resolve",
    /mesmo com a chave correta/.test(semConta.diag.recado || ""), semConta.diag.recado);
  T("mandando criar a conta, e não entrar de novo",
    /criar a conta/.test(semConta.diag.recado || ""), semConta.diag.recado);

  // ── QUAL DAS DUAS CAUSAS DA CHAVE ─────────────────────────────
  //
  // "chave do sistema ausente ou inválida" tem duas causas, e elas
  // davam a MESMA frase: ou o Netlify não tem a variável e a função
  // não mandou nada, ou as duas existem e são diferentes. Uma se
  // resolve configurando, a outra conferindo letra por letra.
  //
  // A função diz num cabeçalho SE mandou a chave. Nunca o valor dela.
  console.log("\n— a função responde, mas sem a chave —");
  const semChaveNoSite = await p.evaluate(async () => {
    const C = window.ISRCRM;
    const json = (o, st, hs) => Promise.resolve(new Response(JSON.stringify(o),
      { status: st || 200,
        headers: Object.assign({ "Content-Type": "application/json" }, hs || {}) }));
    window.fetch = (u) => {
      // a função RESPONDE (o caminho está de pé), mas avisa que não
      // tem a chave; o Apps Script recusa
      if (/netlify\/functions\/base/.test(String(u))) {
        return json({ ok: false, error: "chave do sistema ausente ou inválida" },
          200, { "x-isr-chave": "nao" });
      }
      return window.__original(u);
    };
    C.enviarSync();
    await new Promise((r) => setTimeout(r, 900));
    return { estado: C.syncEstado(), via: C.viaDaBase() };
  });
  T("o caminho usado é a função do site, e não o direto",
    semChaveNoSite.via.via === "funcao", semChaveNoSite.via);
  T("a função diz que não mandou chave", semChaveNoSite.via.chave === "nao",
    semChaveNoSite.via);
  T("e o aviso manda configurar a variável no site",
    /ISR_BASE_CHAVE não chegou/.test(semChaveNoSite.estado.comoResolver || ""),
    semChaveNoSite.estado.comoResolver);
  // o "como resolver" vai em campo PRÓPRIO: no fim do detalhe ele era
  // cortado em 220 caracteres, justo na parte que diz onde mexer
  T("dizendo que o escopo precisa incluir Functions",
    /escopo/.test(semChaveNoSite.estado.comoResolver || "")
    && /Functions/.test(semChaveNoSite.estado.comoResolver || ""),
    semChaveNoSite.estado.comoResolver);

  console.log("\n— a função mandou a chave, e mesmo assim recusou —");
  const chavesDiferentes = await p.evaluate(async () => {
    const C = window.ISRCRM;
    const json = (o, st, hs) => Promise.resolve(new Response(JSON.stringify(o),
      { status: st || 200,
        headers: Object.assign({ "Content-Type": "application/json" }, hs || {}) }));
    window.fetch = (u) => {
      if (/netlify\/functions\/base/.test(String(u))) {
        return json({ ok: false, error: "chave do sistema ausente ou inválida" },
          200, { "x-isr-chave": "sim" });
      }
      return window.__original(u);
    };
    C.enviarSync();
    await new Promise((r) => setTimeout(r, 900));
    return { estado: C.syncEstado(), via: C.viaDaBase() };
  });
  T("a função diz que mandou a chave", chavesDiferentes.via.chave === "sim",
    chavesDiferentes.via);
  T("e o aviso diz que as duas são diferentes",
    /são DIFERENTES/.test(chavesDiferentes.estado.comoResolver || ""),
    chavesDiferentes.estado.comoResolver);
  T("mandando conferir letra por letra, sem espaço e sem aspas",
    /letra por letra/.test(chavesDiferentes.estado.comoResolver || "")
    && /aspas/.test(chavesDiferentes.estado.comoResolver || ""),
    chavesDiferentes.estado.comoResolver);

  console.log("\n— e quando a função nem está configurada —");
  const funcaoSemUrl = await p.evaluate(async () => {
    const C = window.ISRCRM;
    const json = (o, st) => Promise.resolve(new Response(JSON.stringify(o),
      { status: st || 200, headers: { "Content-Type": "application/json" } }));
    window.fetch = (u, o) => {
      if (/netlify\/functions\/base/.test(String(u))) {
        return json({ ok: false, erro: "falta configurar ISR_BASE_URL no Netlify" }, 500);
      }
      if (/script\.teste\.local/.test(String(u))) {
        return json({ ok: false, error: "chave do sistema ausente ou inválida" });
      }
      return window.__original(u, o);
    };
    C.enviarSync();
    await new Promise((r) => setTimeout(r, 900));
    return { estado: C.syncEstado(), via: C.viaDaBase() };
  });
  T("o que a função respondeu não se perde",
    /ISR_BASE_URL/.test(funcaoSemUrl.estado.comoResolver || ""),
    funcaoSemUrl.estado.comoResolver);
  T("e o aviso diz que a resposta veio pelo caminho direto",
    /Apps Script direto/.test(funcaoSemUrl.estado.comoResolver || ""),
    funcaoSemUrl.estado.comoResolver);

  // ── LEITURA RECUSADA NÃO VIRA GRAVAÇÃO ────────────────────────
  //
  // A pior falha possível desta tela, e ela existia: com a leitura
  // recusada, o remoto valia como VAZIO, o local ganhava inteiro e
  // subia por cima da escola. Com a chave faltando a gravação também
  // era recusada e não houve estrago — mas basta uma recusa só na
  // leitura para um aparelho apagar o trabalho de todos, em silêncio.
  console.log("\n— leitura recusada não vira gravação —");
  const soLeituraRecusada = await p.evaluate(async () => {
    const C = window.ISRCRM;
    const json = (o, st) => Promise.resolve(new Response(JSON.stringify(o),
      { status: st || 200, headers: { "Content-Type": "application/json" } }));
    const gravou = [];
    // a função RESPONDE (o caminho está de pé): o que se testa aqui é
    // a recusa da leitura, e não a sessão
    window.fetch = (u, o) => {
      const url = String(u);
      const corpo = String((o && o.body) || "");
      if (/netlify\/functions\/base/.test(url)) {
        if (/sistemaSave/.test(corpo)) {
          gravou.push(1);
          return json({ ok: true, salvoEm: "2026-12-08T00:00:00.000Z" });
        }
        // a LEITURA é recusada; a gravação passaria
        return json({ ok: false, error: "chave do sistema ausente ou inválida" });
      }
      return window.__original(u, o);
    };
    C.enviarSync();
    await new Promise((r) => setTimeout(r, 900));
    return { gravacoes: gravou.length, estado: C.syncEstado() };
  });
  T("com a leitura recusada, nada é gravado por cima",
    soLeituraRecusada.gravacoes === 0, soLeituraRecusada);
  T("e a etapa que falhou é a leitura",
    soLeituraRecusada.estado.etapa === "ler", soLeituraRecusada.estado);
  T("com o motivo da chave", soLeituraRecusada.estado.motivo === "chave_invalida",
    soLeituraRecusada.estado);
  T("e não fica dizendo \"sincronizado\"",
    soLeituraRecusada.estado.status === "erro", soLeituraRecusada.estado);

  // base nova e vazia é outra coisa: ela responde ok, e a primeira
  // gravação tem de acontecer. O que aborta é a recusa, não o vazio.
  const baseVaziaNova = await p.evaluate(async () => {
    const C = window.ISRCRM;
    const json = (o, st) => Promise.resolve(new Response(JSON.stringify(o),
      { status: st || 200, headers: { "Content-Type": "application/json" } }));
    const gravou = [];
    window.fetch = (u, o) => {
      const url = String(u);
      if (/netlify\/functions\/base/.test(url)) return json({}, 401);
      if (/script\.teste\.local/.test(url)) {
        const corpo = String((o && o.body) || "");
        if (/sistemaSave/.test(corpo)) {
          gravou.push(1);
          return json({ ok: true, salvoEm: "2026-12-08T00:00:00.000Z" });
        }
        return json({ ok: true, data: null });
      }
      return window.__original(u, o);
    };
    C.enviarSync();
    await new Promise((r) => setTimeout(r, 900));
    return { gravacoes: gravou.length, estado: C.syncEstado() };
  });
  T("base nova e vazia recebe a primeira gravação",
    baseVaziaNova.gravacoes > 0, baseVaziaNova);
  T("e a sincronização dá certo", baseVaziaNova.estado.status === "ok",
    baseVaziaNova.estado);

  console.log("\n— o teste de conexão separa ler de gravar —");
  await preparar("recusa");
  const teste1 = await p.evaluate(() => window.ISRCRM.testarConexao());
  T("o teste reprova na gravação", teste1.ok === false && teste1.etapa === "gravar", teste1);
  T("e mostra o endereço, encurtado", /script\.teste\.local/.test(teste1.endereco || ""), teste1);

  await preparar("ok");
  const teste2 = await p.evaluate(() => window.ISRCRM.testarConexao());
  T("com os dois caminhos de pé, o teste passa", teste2.ok === true, teste2);
  T("e diz isso em uma frase", /lê e grava/.test(teste2.recado), teste2);

  const depoisDeOk = await p.evaluate(async () => {
    const C = window.ISRCRM;
    C.enviarSync();
    await new Promise(r => setTimeout(r, 900));
    return { estado: C.syncEstado(), diag: C.syncDiagnostico() };
  });
  T("e a sincronização volta a dar certo",
    depoisDeOk.estado.status === "ok", depoisDeOk.estado);
  T("o diagnóstico deixa de acusar erro",
    depoisDeOk.diag.erro === false, depoisDeOk.diag);

  console.log("\n— sem endereço, a frase é outra —");
  const semEndereco = await p.evaluate(async () => {
    const C = window.ISRCRM;
    C.setBackendUrl("");
    const t = await C.testarConexao();
    return t;
  });
  T("o teste diz que falta o endereço",
    semEndereco.ok === false && semEndereco.etapa === "endereço", semEndereco);
  T("e onde configurá-lo",
    /Configurar banco central/.test(semEndereco.recado), semEndereco.recado);

  console.log("\n— o selo leva o motivo para a tela —");
  await p.evaluate(() => {
    window.ISRCRM.setBackendUrl("https://script.teste.local/macros/s/abc/exec");
    window.fetch = () => Promise.reject(new TypeError("Failed to fetch"));
  });
  await p.evaluate(async () => {
    window.ISRCRM.enviarSync();
    await new Promise(r => setTimeout(r, 900));
  });
  const selo = await p.evaluate(() => {
    const el = document.getElementById("isr-shell-sync");
    return el ? { titulo: el.title, cursor: el.style.cursor,
      papel: el.getAttribute("role") } : null;
  });
  if (selo) {
    T("o título do selo traz a frase do motivo",
      /implantação/.test(selo.titulo), selo.titulo.slice(0, 200));
    T("e convida a tocar para testar",
      /testar a conexão/i.test(selo.titulo), selo.titulo.slice(-80));
    T("o selo vira botão quando há erro",
      selo.cursor === "pointer" && selo.papel === "button", selo);
  } else {
    T("a casca desenhou o selo da sincronização", false, "sem #isr-shell-sync");
  }

  T("nenhum erro de página", erros.length === 0, erros);
  await ctx.close();
  await b.close();
  fim();
})();

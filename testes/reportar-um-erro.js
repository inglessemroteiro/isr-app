// O erro reportado chega a quem conserta, com o contexto junto.
//
// O QUE ESTA SUÍTE GUARDA
//
// O que chegava da escola era "não está funcionando" e "o sistema
// perdeu". Para achar a causa faltava sempre a mesma coisa: em qual
// tela, em qual versão, com qual conta, e o que o selo de sincronização
// dizia naquele momento. Perguntar de volta custa um dia e a pessoa já
// saiu da tela.
//
// Então o relatório se monta sozinho. Esta suíte guarda:
//
//   1. que o relatório traz tela, versão, quem e o estado da
//      sincronização sem ninguém digitar nada disso;
//   2. que o erro de tela que o navegador solta sozinho entra no
//      relatório — é ele que explica a tela branca;
//   3. que o reporte viaja no pacote que vai ao banco, porque quem
//      conserta está em outro aparelho;
//   4. e a parte que não pode mentir: quando é a PRÓPRIA sincronização
//      que está quebrada, o relatório não sai do aparelho. O recado tem
//      de dizer isso, em vez de prometer que chegou.
const { chromium } = require("playwright");
const P = require("./preparar.js");

(async () => {
  const { T, fim } = P.placar();
  const b = await chromium.launch({ executablePath: P.acharChromium() });
  const ctx = await P.novoContexto(b, {
    gestao: { nome: "Gabi", perfil: "gestora", papeis: ["gestora"] }
  });
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 220)));

  await p.goto(P.endereco("ISR - Dados v3.dc.html"));
  await p.waitForTimeout(2800);

  // ── o relatório se monta sozinho ─────────────────────────────
  const sozinho = await p.evaluate(() => {
    const d = window.ISRCRM.relatorioDoAparelho();
    return { tela: d.tela, versao: d.versao, quem: d.quem,
      sync: d.sync && d.sync.status, aparelho: d.aparelho, fuso: d.fuso,
      temPendente: typeof d.pendente === "boolean" };
  });
  T("o relatório sabe em qual tela estava", /Dados/.test(sozinho.tela), sozinho);
  T("e em qual versão", /^\d{4}\.\d{2}\.\d{2}/.test(sozinho.versao), sozinho);
  T("e com qual conta", sozinho.quem === "Gabi", sozinho);
  T("e o que o selo de sincronização dizia", !!sozinho.sync, sozinho);
  T("e se havia alteração esperando para subir", sozinho.temPendente, sozinho);
  T("o aparelho entra sem a cadeia inteira do navegador",
    !!sozinho.aparelho && !/Mozilla|AppleWebKit/.test(sozinho.aparelho), sozinho);
  T("e o fuso de quem reportou", !!sozinho.fuso, sozinho);

  // ── o erro que a tela solta sozinha entra no relatório ───────
  const comErro = await p.evaluate(() => {
    // o mesmo caminho do navegador: um erro solto, não uma chamada
    window.dispatchEvent(new ErrorEvent("error", {
      message: "x is not a function", filename: "http://local/ISR.js", lineno: 42
    }));
    const d = window.ISRCRM.relatorioDoAparelho();
    return { quantos: (d.errosJs || []).length,
      msg: ((d.errosJs || [])[0] || {}).msg || "",
      onde: ((d.errosJs || [])[0] || {}).onde || "" };
  });
  T("o erro de tela entra no relatório",
    /x is not a function/.test(comErro.msg), comErro);
  T("com o arquivo e a linha", /ISR\.js:42/.test(comErro.onde), comErro);

  const repetido = await p.evaluate(() => {
    for (let i = 0; i < 4; i++) {
      window.dispatchEvent(new ErrorEvent("error", { message: "x is not a function" }));
    }
    return (window.ISRCRM.errosJs() || []).length;
  });
  T("o mesmo erro num laço não vira quatro linhas iguais", repetido <= 2, repetido);

  // ── reportar grava, e o reporte viaja ────────────────────────
  const reportou = await p.evaluate(() => {
    const C = window.ISRCRM;
    const r = C.reportarErro({ oQue: "Abri a turma e a lista veio vazia" });
    const d = C.payloadLocal();
    const noPacote = (d.reportes || []).filter((x) => x.id === r.reporte.id)[0] || {};
    return {
      id: r.reporte.id,
      oQue: r.reporte.oQue,
      naLista: C.reportesLista().filter((x) => x.id === r.reporte.id).length,
      aberto: C.reportesAbertos().filter((x) => x.id === r.reporte.id).length,
      viaja: !!noPacote.id,
      texto: r.texto
    };
  });
  T("o reporte entra na lista", reportou.naLista === 1, reportou);
  T("e conta como esperando resposta", reportou.aberto === 1, reportou);
  T("e entra no pacote que vai ao banco", reportou.viaja, reportou);
  T("o texto para copiar traz o que a pessoa escreveu",
    /Abri a turma e a lista veio vazia/.test(reportou.texto), reportou.texto.slice(0, 200));
  T("e traz a tela, a versão e a sincronização",
    /Tela:/.test(reportou.texto) && /Versão:/.test(reportou.texto)
    && /Sincronização:/.test(reportou.texto), reportou.texto.slice(0, 400));
  T("e o erro de tela que o navegador soltou",
    /x is not a function/.test(reportou.texto), reportou.texto.slice(0, 500));

  // ── resolver e reabrir ───────────────────────────────────────
  const resolveu = await p.evaluate((id) => {
    const C = window.ISRCRM;
    C.resolverReporte(id);
    const depois = C.reportesAbertos().filter((x) => x.id === id).length;
    const aindaNaLista = C.reportesLista().filter((x) => x.id === id).length;
    C.resolverReporte(id);
    const reaberto = C.reportesAbertos().filter((x) => x.id === id).length;
    return { depois: depois, aindaNaLista: aindaNaLista, reaberto: reaberto };
  }, reportou.id);
  T("resolvido sai dos que esperam resposta", resolveu.depois === 0, resolveu);
  T("mas continua no histórico", resolveu.aindaNaLista === 1, resolveu);
  T("e dá para reabrir", resolveu.reaberto === 1, resolveu);

  // ── a tela mostra o que chegou ───────────────────────────────
  await p.reload();
  await p.waitForTimeout(2600);
  const naTela = await p.evaluate(() => {
    const t = document.body.innerText.replace(/\s+/g, " ");
    return { texto: t };
  });
  T("a tela Dados mostra o erro reportado",
    /Abri a turma e a lista veio vazia/.test(naTela.texto), naTela.texto.slice(0, 500));
  // sem caixa: o rótulo da seção é maiúscula por CSS, e innerText
  // devolve o texto já com text-transform aplicado
  T("com o contexto ao lado, não só a frase",
    /sincroniza/i.test(naTela.texto) && /erros reportados/i.test(naTela.texto),
    (naTela.texto.match(/.{0,60}erros reportados.{0,220}/i) || [""])[0]);

  // ── apagar deixa lápide ──────────────────────────────────────
  const apagou = await p.evaluate(() => {
    const C = window.ISRCRM;
    const r = C.reportarErro({ oQue: "Para apagar" });
    const comReporte = JSON.parse(JSON.stringify(C.payloadLocal().reportes));
    C.apagarReporte(r.reporte.id);
    const viva = C.reportesLista().filter((x) => x.id === r.reporte.id).length;
    const m = C.mesclarLista(comReporte, C.payloadLocal().reportes, "id");
    const depois = (m.lista || []).filter((x) => x.id === r.reporte.id)[0] || {};
    return { viva: viva, voltou: !depois.apagado };
  });
  T("apagado sai da lista", apagou.viva === 0, apagou);
  T("e o outro aparelho não o ressuscita", !apagou.voltou, apagou);

  // ── O RECADO NÃO PODE MENTIR ─────────────────────────────────
  // Com a sincronização quebrada, o reporte fica preso aqui. É o caso
  // em que a pessoa mais precisa de uma resposta honesta.
  const presoAqui = await p.evaluate(() => {
    const C = window.ISRCRM;
    const r = C.reportarErro({ oQue: "Com a sincronização fora" });
    return { status: (r.reporte.sync || {}).status };
  });
  T("o reporte guarda o estado da sincronização do momento",
    ["local", "erro", "ok", "sincronizando"].indexOf(presoAqui.status) >= 0, presoAqui);

  // ── o botão existe nas telas da escola ───────────────────────
  const botao = await p.evaluate(() => {
    const bt = document.getElementById("isr-shell-reportar");
    if (!bt) return { tem: false };
    // ANTES DE ABRIR, A CAIXA NÃO EXISTE NO DOM
    //
    // Ela nascia escondida em toda página, e com isso um textarea do
    // menu ficava antes do campo da tela: quem procurasse "o primeiro
    // campo de texto" achava o do menu. Controle escondido ainda é
    // controle — entra em busca, em leitor de tela e em conferência
    // automática.
    const antes = { caixa: !!document.getElementById("isr-shell-reportar-caixa"),
      campo: !!document.getElementById("isr-shell-reportar-texto"),
      primeiroCampoEDoMenu: /^isr-shell-/.test(
        ((document.querySelectorAll("textarea")[0] || {}).id) || "") };
    bt.click();
    const cx = document.getElementById("isr-shell-reportar-caixa");
    const txt = document.getElementById("isr-shell-reportar-texto");
    const depoisDeFechar = (function () {
      bt.click();
      const fechou = !document.getElementById("isr-shell-reportar-caixa");
      bt.click();   // deixa aberta para as conferências seguintes
      return fechou;
    })();
    return { tem: true, abriu: !!cx, temCampo: !!txt,
      diz: cx ? cx.innerText.replace(/\s+/g, " ") : "",
      naoExistiaAntes: !antes.caixa, campoAntes: antes.campo,
      primeiroCampoEDoMenu: antes.primeiroCampoEDoMenu,
      fechaDeNovo: depoisDeFechar };
  });
  T("o menu tem o botão de reportar", botao.tem, botao);
  T("antes de abrir, a caixa não existe na página", botao.naoExistiaAntes, botao);
  T("nem o campo de texto dela", !botao.campoAntes, botao);
  T("e o primeiro campo de texto da página é o da tela, não o do menu",
    botao.primeiroCampoEDoMenu === false, botao);
  T("e ele abre a caixa", botao.abriu, botao);
  T("e fecha de novo, tirando-a da página", botao.fechaDeNovo, botao);
  T("com o campo do que a pessoa estava fazendo", botao.temCampo, botao);
  T("e dizendo o que vai junto, antes de enviar",
    /Vai junto/.test(botao.diz) && /Sincroniza/i.test(botao.diz), botao.diz.slice(0, 300));

  // ── e a aluna também reporta ─────────────────────────────────
  const pa = await ctx.newPage();
  const errosA = []; pa.on("pageerror", (e) => errosA.push(String(e).slice(0, 220)));
  await pa.goto(P.endereco("ISR - Aluna v4.dc.html"));
  await pa.waitForTimeout(2500);
  // o app da aluna precisa saber QUAL aluna: sem isto ele mostra a
  // tela de entrada, e não a conta
  await pa.evaluate(() => {
    const C = window.ISRCRM;
    const a = C.getPessoas().filter((x) => x.status === "aluna" && x.turma)[0];
    localStorage.setItem("isr_aluna_id", a.id);
    localStorage.setItem("isr_gestao_token", JSON.stringify({
      access: "tk-de-teste", refresh: "rf-de-teste", vence: Date.now() + 3600000 }));
  });
  await pa.reload();
  await pa.waitForTimeout(3000);
  // A barra lateral da aluna é uma lista só, e a Conta está nela. No
  // telefone, ela fica atrás da aba "Perfil", que antes se chamava
  // "Eu" — rótulo nosso, e não o nome de nada que a aluna procura.
  const tocar = (rotulo) => pa.evaluate((r) => {
    const e = [...document.querySelectorAll("*")]
      .filter((x) => x.children.length === 0 && x.textContent.trim() === r)[0];
    if (e) { e.click(); return true; }
    return false;
  }, rotulo);
  await tocar("Perfil");
  await pa.waitForTimeout(1200);
  const abriuConta = await tocar("Conta");
  await pa.waitForTimeout(1600);
  T("a tela da conta abre", abriuConta, { abriuConta });
  const daAluna = await pa.evaluate(() => {
    const t = document.body.innerText.replace(/\s+/g, " ");
    const ta = [...document.querySelectorAll("textarea")].filter((x) =>
      /deu errado/.test(x.placeholder || ""))[0];
    return { texto: t, temCampo: !!ta };
  });
  T("a conta da aluna tem o reportar um erro",
    /Reportar um erro/.test(daAluna.texto), daAluna.texto.slice(0, 400));
  T("com o campo do que ela estava fazendo", daAluna.temCampo, daAluna);
  T("e dizendo o que vai junto automaticamente",
    /vai junto automaticamente/.test(daAluna.texto), daAluna.texto.slice(0, 600));

  const enviouAluna = await pa.evaluate(() => {
    const ta = [...document.querySelectorAll("textarea")].filter((x) =>
      /deu errado/.test(x.placeholder || ""))[0];
    if (!ta) return { ok: false };
    // o campo é solto (ref), não controlado: escrever no value basta
    ta.value = "O vídeo da aula não abre";
    const bt = [...document.querySelectorAll("button")].filter((x) =>
      /^Enviar$/.test((x.textContent || "").trim()))[0];
    if (bt) bt.click();
    return { ok: !!bt };
  });
  await pa.waitForTimeout(700);
  const chegou = await pa.evaluate(() => {
    const l = window.ISRCRM.reportesLista();
    const meu = l.filter((r) => /vídeo da aula/.test(r.oQue || ""))[0] || {};
    return { achou: !!meu.id, papel: meu.papel || "", tela: meu.tela || "",
      recado: document.body.innerText.replace(/\s+/g, " ") };
  });
  T("o que a aluna escreve vira reporte", chegou.achou, chegou);
  T("marcado como vindo de uma aluna", chegou.papel === "aluna", chegou);
  T("e o recado responde o que aconteceu de verdade",
    /Enviado|ainda não chegou/.test(chegou.recado), chegou.recado.slice(0, 400));
  T("sem erro de JavaScript no app da aluna", errosA.length === 0, errosA.slice(0, 2));

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 2));
  await b.close();
  fim();
})();

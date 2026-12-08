// A gravação publicada pela professora chega ao aparelho da aluna.
//
// O QUE ESTA SUÍTE GUARDA
//
// A gravação é publicada num aparelho e assistida em outro: são dois
// sempre, nunca um. A lista chamava agendarSync() como as outras, mas
// não estava no payloadLocal — nada dela subia ao banco. O link ficava
// onde foi escrito, e a aluna abria a biblioteca vazia. Também ficava
// de fora da cópia de segurança.
//
// Guarda três coisas, nesta ordem:
//
//   1. a gravação entra no pacote que vai ao banco, e volta dele;
//   2. a mesclagem leva o link novo ao outro aparelho, em vez de
//      cada um ficar com o seu;
//   3. tirar o link deixa lápide. Sem ela, o aparelho que ainda tem a
//      gravação devolve na mesclagem seguinte o link que alguém tirou
//      — e a aluna volta a ver uma aula que a escola removeu.
//
// A mesma coisa para a meta do período, que tinha o mesmo defeito.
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

  await p.goto(P.endereco("ISR - Painel v3.dc.html"));
  await p.waitForTimeout(2800);

  // ── a gravação entra no pacote que viaja ─────────────────────
  const noPacote = await p.evaluate(() => {
    const C = window.ISRCRM;
    const u = C.turmasLista()[0];
    const label = u.nivel + " · " + u.turma;
    C.setGravacaoDaAula(label, "2031-04-07", "https://exemplo.invalido/um", "Aula Um");
    const d = C.payloadLocal();
    return {
      temCampo: Array.isArray(d.gravacoes),
      quantas: (d.gravacoes || []).length,
      link: ((d.gravacoes || []).filter((g) => g.data === "2031-04-07")[0] || {}).link || "",
      temMetas: Array.isArray(d.metasPeriodo),
      label: label
    };
  });
  T("o pacote que vai ao banco tem a lista de gravações", noPacote.temCampo, noPacote);
  T("e a gravação publicada está nele",
    /exemplo\.invalido\/um/.test(noPacote.link), noPacote);
  T("a meta do período também viaja", noPacote.temMetas, noPacote);

  // ── a mesclagem leva o link ao outro aparelho ────────────────
  // O "outro aparelho" é a lista como estava antes da publicação.
  const mesclou = await p.evaluate((c) => {
    const C = window.ISRCRM;
    const outroAparelho = [];                      // nunca viu gravação nenhuma
    const r = C.mesclarLista(outroAparelho, C.gravacoesRaw(), "id");
    const g = (r.lista || []).filter((x) => x.data === "2031-04-07")[0] || {};
    return { link: g.link || "", quantas: (r.lista || []).length, label: c.label };
  }, { label: noPacote.label });
  T("o outro aparelho recebe a gravação",
    /exemplo\.invalido\/um/.test(mesclou.link), mesclou);

  // ── trocar o link: o novo é o que fica nos dois ──────────────
  const trocou = await p.evaluate((c) => {
    const C = window.ISRCRM;
    const antes = JSON.parse(JSON.stringify(C.gravacoesRaw()));   // o outro aparelho
    C.setGravacaoDaAula(c.label, "2031-04-07", "https://exemplo.invalido/dois", "Aula Um");
    const r = C.mesclarLista(antes, C.gravacoesRaw(), "id");
    const g = (r.lista || []).filter((x) => x.data === "2031-04-07")[0] || {};
    return { link: g.link || "", conflitos: r.conflitos };
  }, { label: noPacote.label });
  T("o link corrigido chega ao outro aparelho",
    /exemplo\.invalido\/dois/.test(trocou.link), trocou);
  T("e a divergência é contada como conflito", trocou.conflitos > 0, trocou);

  // ── tirar o link deixa lápide ────────────────────────────────
  const apagou = await p.evaluate((c) => {
    const C = window.ISRCRM;
    const comLink = JSON.parse(JSON.stringify(C.gravacoesRaw()));  // o outro aparelho
    C.setGravacaoDaAula(c.label, "2031-04-07", "", "Aula Um");
    const cru = C.gravacoesRaw().filter((g) => g.data === "2031-04-07")[0] || {};
    const viva = C.gravacoesLista().filter((g) => g.data === "2031-04-07")[0];
    // a mesclagem com o aparelho que ainda tem o link
    const r = C.mesclarLista(comLink, C.gravacoesRaw(), "id");
    const depois = (r.lista || []).filter((g) => g.data === "2031-04-07")[0] || {};
    return { temLapide: !!cru.apagada, saiuDaLista: !viva,
      voltou: !depois.apagada, linkDepois: depois.link || "" };
  }, { label: noPacote.label });
  T("tirar o link deixa lápide", apagou.temLapide, apagou);
  T("e a gravação sai da lista que as telas leem", apagou.saiuDaLista, apagou);
  T("o aparelho que ainda tinha o link não a ressuscita", !apagou.voltou, apagou);
  T("e o link não volta", apagou.linkDepois === "", apagou);

  // ── a aluna não vê a gravação apagada ───────────────────────
  const paraAluna = await p.evaluate(() => {
    const C = window.ISRCRM;
    const todas = C.gravacoesLista();
    return { comApagada: todas.filter((g) => g.apagada).length, quantas: todas.length };
  });
  T("nenhuma lápide aparece na lista das telas",
    paraAluna.comApagada === 0, paraAluna);

  // ── a meta do período apagada também deixa lápide ───────────
  const meta = await p.evaluate(() => {
    const C = window.ISRCRM;
    C.addMetaPeriodo({ titulo: "Meta Teste", alvo: 5, tipo: "livre" });
    const criada = C.metasPeriodoAll().filter((m) => m.titulo === "Meta Teste")[0] || {};
    const comMeta = JSON.parse(JSON.stringify(C.payloadLocal().metasPeriodo));
    C.removeMetaPeriodo(criada.id);
    const viva = C.metasPeriodoAll().filter((m) => m.id === criada.id)[0];
    const r = C.mesclarLista(comMeta, C.payloadLocal().metasPeriodo, "id");
    const depois = (r.lista || []).filter((m) => m.id === criada.id)[0] || {};
    return { criou: !!criada.id, saiu: !viva, voltou: !depois.apagada };
  });
  T("a meta do período é criada", meta.criou, meta);
  T("apagá-la a tira da lista", meta.saiu, meta);
  T("e o outro aparelho não a ressuscita", !meta.voltou, meta);

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 2));
  await b.close();
  fim();
})();

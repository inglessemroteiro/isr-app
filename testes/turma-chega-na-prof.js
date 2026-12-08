// A turma editada num aparelho chega aos outros.
//
// O QUE ESTA SUÍTE GUARDA
//
// O carimbo `_v` é o que decide quem vence na mesclagem. carimbarLista
// só carimbava registro SEM carimbo: registro que já tinha um ficava
// com o mesmo para sempre. Editar um registro num aparelho não mexia
// no carimbo, e a mesclagem, no empate, fica com a versão que o
// aparelho já tem — então cada um guardava a sua, em silêncio.
//
// Foi assim que a turma sumiu do painel da professora. Trocar o nome
// de alguém da equipe reescreve o campo `teacher` de todas as turmas
// dela e gravava sem carimbar: o aparelho de quem renomeou passou a
// ver a turma com o nome novo, o das outras continuou com o antigo, e
// o painel — que mostra a turma de quem está logada — deixou de
// encontrá-la.
//
// Guarda também o inverso: carimbo que sobe à toa é tão ruim quanto o
// que não sobe, porque faria este aparelho ganhar de uma edição mais
// nova feita em outro.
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

  // ── gravar sem mudar nada não mexe no carimbo ────────────────
  // A turma semeada nasce sem carimbo nenhum; a primeira gravação põe
  // um, e é isso que se quer. O que não pode é a SEGUNDA mexer nele.
  const semMudanca = await p.evaluate(() => {
    const C = window.ISRCRM;
    C.updateTurma("__nao_existe__", {});          // primeira: carimba quem não tinha
    const u = C.turmasLista()[0];
    const antes = u._v || 0;
    C.updateTurma("__nao_existe__", {});          // segunda: não muda nada
    const depois = (C.turmasLista().filter((x) => x.id === u.id)[0] || {})._v || 0;
    return { id: u.id, antes: antes, depois: depois };
  });
  T("a turma sem carimbo ganha um na primeira gravação", semMudanca.antes > 0, semMudanca);
  T("gravar sem mudar nada não mexe no carimbo",
    semMudanca.antes === semMudanca.depois, semMudanca);

  // ── o cenário: uma professora com turma ──────────────────────
  const cen = await p.evaluate(() => {
    const C = window.ISRCRM;
    const u = C.turmasLista().filter((x) => x.teacher)[0];
    const membro = C.equipeLista().filter((m) => m.nome === u.teacher)[0];
    return { turmaId: u.id, label: u.nivel + " · " + u.turma,
      professora: u.teacher, temMembro: !!membro,
      membroId: membro ? membro.id : "", v: u._v || 0 };
  });
  T("há turma com professora", !!cen.turmaId, cen);
  T("e a professora está na equipe", cen.temMembro, cen);

  // ── renomear a professora na equipe ──────────────────────────
  const novo = cen.professora + " Teste";
  const renomeou = await p.evaluate((c) => {
    const C = window.ISRCRM;
    const antes = JSON.parse(JSON.stringify(C.turmasLista()));
    C.updateEquipe(c.membroId, { nome: c.novo });
    const depois = C.turmasLista().filter((x) => x.id === c.turmaId)[0];
    return { teacher: depois.teacher, v: depois._v || 0,
      // o estado do OUTRO aparelho: a lista como estava antes
      remotoAntigo: antes };
  }, { membroId: cen.membroId, novo: novo, turmaId: cen.turmaId });

  T("a turma passa a apontar para o nome novo", renomeou.teacher === novo, renomeou.teacher);
  T("e o carimbo da turma sobe", renomeou.v > cen.v, { antes: cen.v, depois: renomeou.v });

  // ── a mesclagem leva a edição para o outro aparelho ──────────
  const mesclou = await p.evaluate((c) => {
    const C = window.ISRCRM;
    const local = C.turmasLista();                 // este aparelho, já editado
    const r = C.mesclarLista(c.remotoAntigo, local, "id");  // o outro, com a versão velha
    const u = (r.lista || []).filter((x) => x.id === c.turmaId)[0] || {};
    return { teacher: u.teacher, conflitos: r.conflitos };
  }, { remotoAntigo: renomeou.remotoAntigo, turmaId: cen.turmaId });

  T("o outro aparelho recebe o nome novo", mesclou.teacher === novo, mesclou);
  T("e a divergência é contada como conflito", mesclou.conflitos > 0, mesclou);

  // ── a turma aparece no painel de quem a conduz ───────────────
  const noPainel = await p.evaluate((c) => {
    const C = window.ISRCRM;
    const ocup = C.ocupacaoTurmas ? C.ocupacaoTurmas() : [];
    return { daProfessora: ocup.filter((u) => u.teacher === c.novo).length,
      doNomeAntigo: ocup.filter((u) => u.teacher === c.antigo).length };
  }, { novo: novo, antigo: cen.professora });
  T("a turma está com a professora de nome novo", noPainel.daProfessora > 0, noPainel);
  T("e não ficou presa ao nome antigo", noPainel.doNomeAntigo === 0, noPainel);

  // ── a mesma trava para as outras listas editadas no lugar ────
  // Gravação, tarefa e programa são editados no lugar do mesmo jeito
  // que a turma. Se o carimbo não subir, a correção também não chega.
  const outras = await p.evaluate(() => {
    const C = window.ISRCRM;
    const out = {};

    // gravação: publicar e depois trocar o link
    const u = C.turmasLista()[0];
    const label = u.nivel + " · " + u.turma;
    C.setGravacaoDaAula(label, "2031-04-07", "https://exemplo.invalido/um", "Um");
    const g0 = C.gravacoesLista().filter((x) => x.data === "2031-04-07")[0];
    const antesG = (g0 || {})._v || 0;
    C.setGravacaoDaAula(label, "2031-04-07", "https://exemplo.invalido/dois", "Um");
    const g1 = C.gravacoesLista().filter((x) => x.data === "2031-04-07")[0] || {};
    out.gravacao = { antes: antesG, depois: g1._v || 0, link: g1.link || "" };

    // pendência: criar e depois marcar como feita
    // addTarefa devolve a LISTA, não a pendência
    const lista = C.addTarefa({ titulo: "Pendência Teste", por: "Gabi" }) || [];
    const criada = lista.filter((x) => x.titulo === "Pendência Teste")[0] || {};
    const id = criada.id;
    const t0 = C.tarefasLista().filter((x) => x.id === id)[0];
    const antesT = (t0 || {})._v || 0;
    C.setTarefaFeita(id, true);
    const t1 = C.tarefasLista().filter((x) => x.id === id)[0]
      || { _v: (C.tarefasLista().length ? 0 : 0) };
    out.tarefa = { antes: antesT, depois: (t1 || {})._v || 0, sumiu: !t1 };
    return out;
  });
  T("trocar o link da gravação sobe o carimbo",
    !!outras.gravacao && outras.gravacao.depois > outras.gravacao.antes, outras.gravacao);
  T("e o link novo é o que fica",
    !!outras.gravacao && /dois/.test(outras.gravacao.link), outras.gravacao);
  T("marcar a pendência como feita sobe o carimbo",
    !!outras.tarefa && outras.tarefa.depois > outras.tarefa.antes, outras.tarefa);

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 2));
  await b.close();
  fim();
})();

// A turma sem chamada aparece na lista da tela de Gravações.
//
// O QUE A ESCOLA PEDIU
//
// A escola tinha as sete gravações da Essentials MON na mão, abriu a
// tela de Gravações para preencher a pasta e não achou a turma na
// lista. A lista saía das CHAMADAS já lançadas: turma que ninguém
// lançou não aparecia, e não havia como escolhê-la.
//
// É a mesma exigência de chamada que já tinha sido cancelada no resto
// do caminho, sobrando num canto. A turma existe porque está na lista
// de turmas da escola. A chamada diz quem estava em cada aula.
//
// O QUE ESTA SUÍTE GUARDA
//
//   — toda turma da escola está na lista, lançada ou não;
//   — a lista vem em ordem, porque são dezenas;
//   — o rótulo da lista é o mesmo que o preenchimento da pasta usa
//     para achar a turma: se os dois saírem diferentes, escolher na
//     lista não acha aula nenhuma.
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
  await p.goto(P.endereco("ISR - Gravacoes v3.dc.html"));
  await p.waitForTimeout(2800);
  // a pasta de uma turma, colada à mão, fica atrás deste botão: o
  // normal agora é o sistema ler todas as pastas sozinho
  await p.click("button:has-text('colar a pasta de uma turma à mão')");
  await p.waitForTimeout(300);

  const dados = await p.evaluate(() => {
    const C = window.ISRCRM;
    const todas = (C.turmasLista() || []).map((t) => t.nivel + " · " + t.turma);
    // a turma que não tem chamada nenhuma
    const semChamada = todas.filter((label) => {
      const m = C.chamadasAll();
      return !Object.keys(m).some((k) => m[k] && m[k].turma === label);
    });
    const naTela = [...document.querySelectorAll("select option")]
      .map((o) => (o.textContent || "").trim());
    return { todas: todas, semChamada: semChamada, naTela: naTela };
  });

  console.log("— toda turma está na lista —");
  const faltando = dados.todas.filter((x) => dados.naTela.indexOf(x) < 0);
  T("há turmas na escola", dados.todas.length >= 3, dados.todas.length);
  T("nenhuma turma falta na lista", faltando.length === 0, faltando.slice(0, 5));
  T("inclusive as que não têm chamada nenhuma",
    dados.semChamada.every((x) => dados.naTela.indexOf(x) >= 0),
    dados.semChamada.slice(0, 5));

  console.log("\n— a lista vem em ordem —");
  const daEscola = dados.naTela.filter((x) => dados.todas.indexOf(x) >= 0);
  const ordenada = daEscola.slice().sort((a, c) => a.localeCompare(c));
  T("as turmas da escola estão em ordem",
    daEscola.join("|") === ordenada.join("|"), daEscola.slice(0, 6));

  console.log("\n— o rótulo da lista é o que o preenchimento usa —");
  const casa = await p.evaluate(() => {
    const C = window.ISRCRM;
    const arquivo = [{ id: "1AAA", nome: "Turma - 2026/11/09 09:00 – Recording",
      link: "https://drive.google.com/file/d/1AAA/view" }];
    const comPlano = (C.turmasLista() || [])
      .filter((t) => (C.planoSessoes(t.id) || []).length > 0)[0];
    // a turma que não aponta para programa nenhum: está na lista, e o
    // preenchimento diz que ela não tem aula, em vez de sumir
    const semPlano = (C.turmasLista() || [])
      .filter((t) => (C.planoSessoes(t.id) || []).length === 0)[0];
    const rodar = (t) => {
      if (!t) return null;
      const r = C.casarGravacoesComAulas(t.nivel + " · " + t.turma, arquivo);
      return { turma: t.nivel + " · " + t.turma, casados: r.casados.length,
        semAula: (r.semAula || []).length, n: r.casados[0] ? r.casados[0].n : 0 };
    };
    return { com: rodar(comPlano), sem: rodar(semPlano) };
  });
  T("numa turma com plano, a gravação acha a aula 1",
    !!casa.com && casa.com.casados === 1 && casa.com.n === 1, casa.com);
  T("o rótulo da lista é o mesmo que o preenchimento usa",
    !!casa.com && dados.naTela.indexOf(casa.com.turma) >= 0, casa.com);
  T("turma sem programa fica na lista, e o arquivo sobra à vista",
    !casa.sem || (casa.sem.casados === 0 && casa.sem.semAula === 1
      && dados.naTela.indexOf(casa.sem.turma) >= 0), casa.sem);

  console.log("\n— a aula sem chamada está na lista principal —");
  const principal = await p.evaluate(() => {
    const C = window.ISRCRM;
    const aulas = C.aulasParaGravacao("", 120) || [];
    const semCh = aulas.filter((a) => !a.temChamada);
    const comCh = aulas.filter((a) => a.temChamada);
    // a mesma turma+data não pode vir duas vezes: a tela guarda o
    // estado de edição por turma+data, e repetir embaralharia as duas
    const chaves = aulas.map((a) => a.turma + "|" + a.data);
    const repetidas = chaves.filter((k, i) => chaves.indexOf(k) !== i);
    const naTela = [...document.querySelectorAll("*")]
      .filter((x) => x.children.length === 0).map((x) => (x.textContent || "").trim());
    const uma = semCh[0] || null;
    return { quantas: aulas.length, semCh: semCh.length, comCh: comCh.length,
      repetidas: repetidas, uma: uma,
      naTela: uma ? naTela.indexOf(uma.turma) >= 0 : false,
      todasComTotal: semCh.every((a) => a.total > 0) };
  });
  T("há aulas sem chamada lançada na lista", principal.semCh >= 1, principal);
  T("e aulas com chamada também", principal.comCh >= 1, principal);
  T("nenhuma turma+data aparece duas vezes",
    principal.repetidas.length === 0, principal.repetidas.slice(0, 4));
  T("a aula sem chamada diz quantas alunas veem o link",
    principal.todasComTotal === true, principal.uma);

  T("nenhum erro de JavaScript", erros.length === 0, erros.slice(0, 2));
  await b.close();
  fim();
})();

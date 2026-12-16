/* ════════════════════════════════════════════════════════════════
   ISR — barra de navegação unificada
   ----------------------------------------------------------------
   Injetada em todas as telas (gestão, painel do professor e app),
   pra tudo parecer UM app só. Aparece apenas para a equipe logada
   na gestão (isr_gestao_user).

   A navegação é organizada por assunto, não por departamento nem por
   telas soltas — cada módulo abre um menu com as telas dele:

     Central       → Central · Mensagens
     CRM           → Leads · Matrícula · Calculadora · Importar leads
     Alunas        → Alunas · Perfil · Acompanhamento · Certificados · App
     Pedagógico    → Turmas · Painel · Agenda · Programa
     Financeiro    → Caixa · Contas a receber · Folha · Importar
     Marketing     → Marketing
     Configurações → Equipe · Conexão · Dados

   Toda tela de trabalho tem porta de entrada aqui. Se uma tela não
   está nesta lista, ela não existe para quem usa o sistema.

   Cada tela declara quais perfis a enxergam; uma área só aparece
   se sobrar pelo menos uma tela nela.
   ════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (window.top !== window.self) return; // miniaturas do launcher ficam de fora

  var user = null;
  try { user = JSON.parse(localStorage.getItem("isr_gestao_user")) || null; } catch (e) {}
  if (!user) return;

  // ── a base da escola, em qualquer aparelho ────────────────────
  // A Érika entrou no computador dela e viu 0 alunas, 0 turmas,
  // "nenhuma pendência" — o sistema inteiro em branco. Não era erro de
  // permissão: o endereço da base central estava gravado só no aparelho
  // da Gabi, e nenhuma tela puxa do servidor sozinha. Aqui, que roda em
  // toda tela de gestão, o aparelho encontra a base e busca os dados na
  // primeira vez.
  // Roda de dentro do render: este arquivo é carregado antes do
  // crm-data.js, então no topo o ISRCRM ainda não existe.
  var puxandoBase = false;
  function conectarEPuxar() {
    try {
      if (!window.ISRCRM || !window.ISRCRM.conectarPadrao) return;
      window.ISRCRM.conectarPadrao();
      if (!window.ISRCRM.baseVazia() || !window.ISRCRM.backendUrl()) return;
      puxandoBase = true;
      window.ISRCRM.carregarDoBackend(function (ok) {
        puxandoBase = false;
        // as telas já estão desenhadas quando os dados chegam
        if (ok) { try { window.dispatchEvent(new Event("isr-dados")); } catch (e) {} }
        try { pintarBase(); } catch (e) {}
      });
    } catch (e) { puxandoBase = false; }
  }

  // Seis áreas, um destino por item. Três regras que mantêm o menu do
  // tamanho de uma cabeça:
  //   1. lugar onde alguém trabalha → item de menu;
  //   2. outra vista do mesmo dado → aba dentro da tela dona do assunto;
  //   3. precisa de um registro escolhido antes → não entra no menu, abre
  //      de dentro do registro (perfil, certificado, matrícula, app da aluna).
  // Área nova só quando a sétima realmente não couber em nenhuma das seis.
  var AREAS = [
    {
      // A tela que se abre primeiro: o que está esperando alguém.
      id: "central", label: "Central", cor: "#9ec970",
      itens: [
        { label: "Central", desc: "Tarefas, alertas e pendências de quem abriu", href: "ISR - Central v3.dc.html", perfis: null },
        { label: "Mensagens", desc: "Modelos de WhatsApp por situação", href: "ISR - Mensagens v3.dc.html", perfis: ["gestora", "comercial", "operacao"] }
      ]
    },
    {
      // Quem quer entrar: do primeiro contato até a matrícula.
      id: "crm", label: "CRM", cor: "#e07856",
      itens: [
        { label: "Leads", desc: "Funil do contato à matrícula · a matrícula começa no cartão da lead", href: "ISR - CRM v3.dc.html", perfis: ["gestora", "comercial", "operacao"] },
        { label: "Metas", desc: "Leads, matrículas e renovações da campanha contra a meta, semana a semana", href: "ISR - Metas v3.dc.html", perfis: ["gestora", "comercial", "operacao"] },
        { label: "Matrículas do ciclo", desc: "Origem, turma e valor de cada matrícula nova", href: "ISR - Matriculas ciclo v3.dc.html", perfis: ["gestora", "comercial"] },
        { label: "Marketing", desc: "Origem dos leads, conversão e metas", href: "ISR - Marketing v3.dc.html", perfis: ["gestora", "comercial"] },
        { label: "Calculadora de preços", desc: "Simulação de parcelas, desconto e sinal", href: "ISR - Calculadora v3.dc.html", perfis: ["gestora", "comercial"] },
        { label: "Importar leads", desc: "Da planilha, do Jotform ou do systeme", href: "ISR - Importar v3.dc.html?aba=leads", perfis: ["gestora", "comercial", "operacao"] }
      ]
    },
    {
      // Tudo sobre as pessoas que estudam aqui.
      id: "alunas", label: "Alunas", cor: "#fc9082",
      itens: [
        { label: "Alunas", desc: "Cadastro único: lead, aluna, pausada · o perfil, o certificado e o app da aluna abrem daqui", href: "ISR - Alunas v3.dc.html", perfis: ["gestora", "comercial", "professora", "operacao"] },
        { label: "Acompanhamento", desc: "Quem precisa de contato, por satisfação e desenvolvimento", href: "ISR - Acompanhamento v3.dc.html", perfis: ["gestora", "comercial", "professora", "operacao"] }
      ]
    },
    {
      // Tudo que a escola entrega: grupo, particular, programa, book club.
      // A Érika (operacao) também vê — ela dá suporte a aluna e professora.
      id: "pedagogico", label: "Pedagógico", cor: "#348a8e",
      itens: [
        { label: "Turmas & Projetos", desc: "Turmas, particulares, projetos e materiais", href: "ISR - Turmas v3.dc.html", perfis: ["gestora", "comercial", "professora", "operacao"] },
        { label: "Programas", desc: "O repositório do que a escola ensina, por nível", href: "ISR - Programas v3.dc.html", perfis: ["gestora", "operacao"] },
        { label: "Painel do Professor", desc: "Aulas da semana, chamada e diário de classe", href: "ISR - Painel v3.dc.html", perfis: ["gestora", "professora", "extra", "shadow", "operacao"] },
        { label: "Agenda", desc: "Calendário da escola, aulas extras e Book Club", href: "ISR - Agenda v3.dc.html", perfis: null },
      ]
    },
    {
      // Todo o dinheiro num lugar só.
      id: "financeiro", label: "Financeiro", cor: "#d4a574",
      itens: [
        { label: "Caixa", desc: "Resultado do mês, conciliação e conferência", href: "ISR - Caixa v3.dc.html", perfis: ["gestora", "operacao"] },
        { label: "Contas a receber", desc: "Quem deve, há quanto tempo e o que vence", href: "ISR - Cobrança v3.dc.html", perfis: ["gestora", "operacao", "comercial"] },
        { label: "Folha", desc: "Pagamento da equipe no mês e comissão", href: "ISR - Folha v3.dc.html", perfis: ["gestora"] },
        { label: "Importar pagamentos", desc: "Importar o Controle de Pagamento da planilha", href: "ISR - Importar v3.dc.html", perfis: ["gestora", "operacao"] }
      ]
    },
    {
      // O que se mexe uma vez por mês, fora da tela do dia a dia.
      id: "config", label: "Configurações", cor: "#9c6f56",
      itens: [
        { label: "Equipe", desc: "Integrantes, funções, acessos e remuneração", href: "ISR - Equipe v3.dc.html", perfis: ["gestora"] },
        { label: "Conexão", desc: "Configuração da base de dados central", href: "gestao.html?config", perfis: ["gestora"] },
        { label: "Dados", desc: "Cópias de segurança, exportação e retenção", href: "ISR - Dados v3.dc.html", perfis: ["gestora"] }
      ]
    }
  ];

  var path = "";
  try { path = decodeURIComponent(window.location.pathname || ""); } catch (e) {}

  function visivel(item) {
    if (!item.perfis) return true;
    if (item.perfis.indexOf(user.perfil) >= 0) return true;
    var papeis = user.papeis || [];
    for (var i = 0; i < papeis.length; i++)
      if (item.perfis.indexOf(papeis[i]) >= 0) return true;
    return false;
  }

  var busca = "";
  try { busca = decodeURIComponent(window.location.search || ""); } catch (e) {}

  function ativa(item) {
    var base = item.href.split("?")[0].replace(".dc.html", "").replace(".html", "");
    if (base.length <= 3 || path.indexOf(base) < 0) return false;
    // Importar tem duas portas — leads no CRM, pagamentos no Financeiro.
    // Sem olhar a aba da URL, o menu acendia sempre a primeira delas.
    var aba = (item.href.split("aba=")[1] || "").split("&")[0];
    if (!aba) return true;
    return busca.indexOf("aba=" + aba) >= 0;
  }

  // só as áreas que sobraram algo pra esta pessoa
  var areas = AREAS.map(function (a) {
    var itens = a.itens.filter(visivel);
    return { id: a.id, label: a.label, cor: a.cor, itens: itens };
  }).filter(function (a) { return a.itens.length > 0; });

  var areaAtual = null, telaAtual = null;
  areas.forEach(function (a) {
    a.itens.forEach(function (it) {
      if (ativa(it) && !telaAtual) { areaAtual = a; telaAtual = it; }
    });
  });

  var aberto = null; // id da área com o menu aberto

  function link(item, cor) {
    var a = document.createElement("a");
    a.href = encodeURI(item.href);
    var on = telaAtual === item;
    a.style.cssText = "display:block;text-decoration:none;padding:9px 12px;border-radius:8px;border-left:3px solid " +
      (on ? cor : "transparent") + ";" + (on ? "background:#f6eee4;" : "");
    var t = document.createElement("div");
    t.textContent = item.label;
    t.style.cssText = "font-size:13px;font-weight:700;color:#164951;";
    var d = document.createElement("div");
    d.textContent = item.desc;
    d.style.cssText = "font-size:11px;color:#8a7c6b;margin-top:2px;line-height:1.35;";
    a.appendChild(t); a.appendChild(d);
    a.onmouseenter = function () { if (!on) a.style.background = "#f9f4ec"; };
    a.onmouseleave = function () { if (!on) a.style.background = "transparent"; };
    return a;
  }

  function render() {
    if (document.getElementById("isr-nav")) return;
    // Dentro de um iframe (a página embutida no portal da aluna), o menu
    // da gestão não faz sentido e briga com o menu do portal: some.
    try { if (window.self !== window.top) return; } catch (e) { return; }

    var bar = document.createElement("nav");
    bar.id = "isr-nav";
    bar.style.cssText = "position:sticky;top:0;z-index:9999;display:flex;align-items:center;gap:3px;background:#0f333a;padding:8px 14px;box-shadow:0 2px 10px rgba(0,0,0,0.25);font-family:'Helvetica Neue','Helvetica',sans-serif;";

    var marca = document.createElement("a");
    marca.textContent = "ISR";
    marca.href = encodeURI("ISR - Central v3.dc.html");
    marca.style.cssText = "flex:none;text-decoration:none;font-size:12px;font-weight:700;letter-spacing:2px;color:#9ec970;margin-right:12px;";
    bar.appendChild(marca);

    // ── botão de menu (celular) ─────────────────────────────────
    var btnMenu = document.createElement("button");
    btnMenu.id = "isr-nav-burger";
    btnMenu.textContent = (areaAtual ? areaAtual.label : "Menu") + "  ▾";
    btnMenu.style.cssText = "display:none;flex:none;border:0;background:rgba(255,255,255,0.12);color:#fff;font-size:12px;font-weight:700;padding:7px 13px;border-radius:999px;cursor:pointer;font-family:inherit;";
    bar.appendChild(btnMenu);

    // ── áreas (desktop) ─────────────────────────────────────────
    var grupos = document.createElement("div");
    grupos.id = "isr-nav-areas";
    grupos.style.cssText = "display:flex;align-items:center;gap:3px;";

    areas.forEach(function (a) {
      var wrap = document.createElement("div");
      wrap.style.cssText = "position:relative;flex:none;";

      var b = document.createElement("button");
      b.textContent = a.label;
      var on = areaAtual === a;
      b.style.cssText = "border:0;background:" + (on ? "rgba(255,255,255,0.14)" : "transparent") +
        ";color:" + (on ? "#fff" : "rgba(255,255,255,0.72)") +
        ";font-size:12px;font-weight:700;padding:7px 12px;border-radius:999px;cursor:pointer;white-space:nowrap;font-family:inherit;";

      var painel = document.createElement("div");
      painel.className = "isr-nav-painel";
      painel.style.cssText = "display:none;position:absolute;top:calc(100% + 8px);left:0;min-width:250px;background:#fdfbf8;border:1px solid #eee3d6;border-radius:12px;box-shadow:0 10px 30px rgba(15,51,58,0.22);padding:6px;";

      var titulo = document.createElement("div");
      titulo.textContent = a.label;
      titulo.style.cssText = "font-size:10px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:" + a.cor + ";padding:8px 12px 6px;";
      painel.appendChild(titulo);
      a.itens.forEach(function (it) { painel.appendChild(link(it, a.cor)); });

      b.onclick = function (ev) {
        ev.stopPropagation();
        var jaAberto = aberto === a.id;
        fechar();
        if (!jaAberto) { aberto = a.id; painel.style.display = "block"; }
      };
      wrap.appendChild(b);
      wrap.appendChild(painel);
      grupos.appendChild(wrap);

      a._fechar = function () { painel.style.display = "none"; };
      // indicador da área ativa
      if (on) {
        var risco = document.createElement("span");
        risco.style.cssText = "position:absolute;left:12px;right:12px;bottom:-1px;height:2px;border-radius:2px;background:" + a.cor + ";";
        wrap.appendChild(risco);
      }
    });
    bar.appendChild(grupos);

    var spacer = document.createElement("span");
    spacer.style.cssText = "flex:1;min-width:8px;";
    bar.appendChild(spacer);

    // ── estado da sincronização ──────────────────────────────────
    // Sem isto, uma falha de sincronização é silenciosa: você continua
    // trabalhando achando que salvou.
    var sync = document.createElement("span");
    sync.id = "isr-nav-sync";
    sync.style.cssText = "flex:none;display:inline-flex;align-items:center;gap:6px;font-size:11px;padding:5px 11px;border-radius:999px;margin-right:8px;cursor:default;";
    var pino = document.createElement("span");
    pino.style.cssText = "width:7px;height:7px;border-radius:50%;flex:none;";
    var txt = document.createElement("span");
    sync.appendChild(pino); sync.appendChild(txt);

    function pintarSync(st) {
      var s = (st && st.status) || "local";
      var mapa = {
        ok: { cor: "#9ec970", label: "sincronizado", fundo: "rgba(158,201,112,0.14)" },
        sincronizando: { cor: "#d4a574", label: "sincronizando", fundo: "rgba(212,165,116,0.16)" },
        erro: { cor: "#f4a099", label: "falha ao sincronizar", fundo: "rgba(244,160,153,0.18)" },
        local: { cor: "#b8ada0", label: "só neste aparelho", fundo: "rgba(255,255,255,0.08)" }
      };
      var m = mapa[s] || mapa.local;
      pino.style.background = m.cor;
      txt.textContent = m.label;
      txt.style.color = m.cor;
      sync.style.background = m.fundo;
      var quando = st && st.em ? new Date(st.em).toLocaleString("pt-BR") : "";
      // o motivo da falha também aqui: esta barra é a que aparece nas
      // telas que não usam a casca lateral
      var diag = null;
      if (s === "erro") {
        try { diag = window.ISRCRM && window.ISRCRM.syncDiagnostico
          ? window.ISRCRM.syncDiagnostico() : null; } catch (e) {}
      }
      sync.title = s === "erro"
        ? ((diag ? "Falhou " + diag.etapa + ". " + diag.recado + " " : "")
           + "As suas alterações estão salvas neste aparelho e serão reenviadas."
           + (diag && diag.detalhe ? "\n\n" + diag.detalhe : ""))
        : (s === "local" ? "Sem banco central configurado: os dados ficam só neste aparelho."
                         : "Última sincronização: " + quando +
                           (st.conflitos ? " · " + st.conflitos + " registro(s) mesclado(s)" : ""));
    }
    try { pintarSync(window.ISRCRM && window.ISRCRM.syncEstado ? window.ISRCRM.syncEstado() : null); }
    catch (e) { pintarSync(null); }
    window.addEventListener("isr-sync", function (e) { pintarSync(e.detail); });
    bar.appendChild(sync);

    // ── versão publicada ─────────────────────────────────────────
    // Toca para forçar a atualização: o navegador do celular às vezes
    // segura a versão antiga mesmo depois de uma publicação nova.
    var ver = document.createElement("button");
    ver.id = "isr-nav-versao";
    var V = window.ISR_VERSAO || { numero: "?", data: "", nota: "" };
    ver.textContent = "v" + V.numero;
    ver.title = "Versão publicada: " + V.numero + (V.data ? " · " + V.data : "")
      + (V.nota ? "\n" + V.nota : "")
      + "\n\nToque para descartar a cópia guardada pelo navegador e recarregar.";
    ver.style.cssText = "flex:none;border:1px solid rgba(255,255,255,0.14);background:transparent;"
      + "color:rgba(255,255,255,0.45);font-size:10px;font-family:inherit;padding:4px 9px;"
      + "border-radius:999px;margin-right:8px;cursor:pointer;white-space:nowrap;";
    ver.onclick = function () {
      ver.textContent = "atualizando";
      var passos = [];
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
        passos.push(navigator.serviceWorker.getRegistrations().then(function (rs) {
          return Promise.all(rs.map(function (r) { return r.unregister(); }));
        }).catch(function () {}));
      }
      if (window.caches && caches.keys) {
        passos.push(caches.keys().then(function (ks) {
          return Promise.all(ks.map(function (k) { return caches.delete(k); }));
        }).catch(function () {}));
      }
      Promise.all(passos).then(function () {
        // a query quebra o cache do próprio endereço
        var u = location.href.split("#")[0];
        location.replace(u + (u.indexOf("?") >= 0 ? "&" : "?") + "_v=" + Date.now());
      });
    };
    bar.appendChild(ver);

    var quem = document.createElement("span");
    quem.id = "isr-nav-quem";
    quem.textContent = user.nome;
    quem.style.cssText = "flex:none;font-size:11px;color:rgba(255,255,255,0.55);margin-right:8px;white-space:nowrap;";
    bar.appendChild(quem);

    var sair = document.createElement("button");
    sair.textContent = "sair";
    sair.style.cssText = "flex:none;border:1px solid rgba(255,255,255,0.25);background:transparent;color:rgba(255,255,255,0.7);font-size:10.5px;font-weight:600;padding:5px 11px;border-radius:999px;cursor:pointer;font-family:inherit;";
    sair.onclick = function () {
      try { window.ISRCRM.sairGestao(); }
      catch (e) { try { localStorage.removeItem("isr_gestao_user"); } catch (e2) {} }
      window.location.href = "gestao.html";
    };
    bar.appendChild(sair);

    // ── gaveta do celular: todas as áreas de uma vez ────────────
    var gaveta = document.createElement("div");
    gaveta.id = "isr-nav-gaveta";
    gaveta.style.cssText = "display:none;position:sticky;top:44px;z-index:9998;background:#fdfbf8;border-bottom:1px solid #eee3d6;box-shadow:0 10px 24px rgba(15,51,58,0.18);padding:8px 10px 12px;max-height:70vh;overflow-y:auto;font-family:'Helvetica Neue','Helvetica',sans-serif;";
    areas.forEach(function (a) {
      var t = document.createElement("div");
      t.textContent = a.label;
      t.style.cssText = "font-size:10px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:" + a.cor + ";padding:10px 12px 4px;";
      gaveta.appendChild(t);
      a.itens.forEach(function (it) { gaveta.appendChild(link(it, a.cor)); });
    });

    btnMenu.onclick = function (ev) {
      ev.stopPropagation();
      var abrindo = gaveta.style.display === "none";
      fechar();
      gaveta.style.display = abrindo ? "block" : "none";
      btnMenu.textContent = (areaAtual ? areaAtual.label : "Menu") + (abrindo ? "  ▴" : "  ▾");
    };

    function fechar() {
      aberto = null;
      areas.forEach(function (a) { if (a._fechar) a._fechar(); });
      gaveta.style.display = "none";
      btnMenu.textContent = (areaAtual ? areaAtual.label : "Menu") + "  ▾";
    }
    document.addEventListener("click", fechar);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") fechar(); });

    var css = document.createElement("style");
    css.textContent =
      "@media (max-width: 860px){" +
      "#isr-nav-areas{display:none !important;}" +
      "#isr-nav-burger{display:block !important;}" +
      "#isr-nav-quem{display:none;}" +
      "#isr-nav-sync span:last-child{display:none;}" +
      "#isr-nav-versao{padding:4px 7px;margin-right:4px;font-size:9px;}" +
      "#isr-nav-sync{padding:6px;margin-right:4px;}" +
      "}";
    document.head.appendChild(css);

    document.body.insertBefore(gaveta, document.body.firstChild);
    document.body.insertBefore(bar, document.body.firstChild);
    conectarEPuxar();
    pintarBase();
  }

  // ── aviso de base vazia ───────────────────────────────────────
  // Um sistema sem dados desenha telas que parecem corretas: "0 alunas
  // ativas", "nenhuma pendência", "nenhuma aluna com esses filtros".
  // Quem abre acredita. A faixa existe para que a tela em branco diga
  // que está em branco por falta de conexão, e não por falta de aluna.
  function pintarBase() {
    var velha = document.getElementById("isr-nav-base");
    if (velha) velha.remove();
    var vazia = true;
    try { vazia = window.ISRCRM && window.ISRCRM.baseVazia && window.ISRCRM.baseVazia(); }
    catch (e) { vazia = false; }
    if (!vazia) return;
    if (!document.body) return;
    var faixa = document.createElement("div");
    faixa.id = "isr-nav-base";
    faixa.style.cssText = "background:#fdece9;border-bottom:1px solid #f2c9c1;color:#a4483a;"
      + "font-size:12px;font-family:'Helvetica Neue',Helvetica,sans-serif;padding:10px 16px;"
      + "display:flex;align-items:center;gap:10px;flex-wrap:wrap;";
    var txt = document.createElement("span");
    txt.textContent = puxandoBase
      ? "Buscando os dados da escola neste aparelho…"
      : "Este aparelho não tem os dados da escola. Os números abaixo estão zerados por isso, não porque a escola esteja vazia.";
    faixa.appendChild(txt);
    if (!puxandoBase) {
      var bt = document.createElement("button");
      bt.textContent = "Tentar de novo";
      bt.style.cssText = "border:1px solid #e0a79c;background:#fff;color:#a4483a;font-size:11px;"
        + "font-weight:700;font-family:inherit;padding:5px 12px;border-radius:999px;cursor:pointer;";
      bt.onclick = function () {
        bt.disabled = true; txt.textContent = "Buscando os dados da escola neste aparelho…";
        try {
          window.ISRCRM.conectarPadrao();
          window.ISRCRM.carregarDoBackend(function (ok) {
            if (ok) { try { window.dispatchEvent(new Event("isr-dados")); } catch (e) {} }
            pintarBase();
          });
        } catch (e) { pintarBase(); }
      };
      faixa.appendChild(bt);
    }
    var nav = document.getElementById("isr-nav");
    if (nav && nav.parentNode) nav.parentNode.insertBefore(faixa, nav.nextSibling);
    else document.body.insertBefore(faixa, document.body.firstChild);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", render);
  else render();
})();

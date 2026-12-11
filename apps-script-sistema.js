// ════════════════════════════════════════════════════════════════
// ISR — BANCO CENTRAL DO SISTEMA (aposentando as planilhas · fase 1)
//
// "O sistema faz, a planilha carimba." — Gabi
//
// Este script transforma uma planilha do Google em banco de dados
// invisível + backup legível do Sistema da Escola:
//
//   • O sistema salva TUDO aqui (pessoas, custos, modelos) — a mesma
//     base para Gabi, Érika e Carla, em qualquer aparelho.
//   • A cada salvamento, além do dado bruto, o script CARIMBA abas
//     legíveis ("Backup · Pessoas", "Backup · Custos") — se o app
//     der pau, a informação está lá, aberta e organizada.
//
// COMO INSTALAR (5 minutos, uma vez só):
//   1. Crie uma planilha nova no Drive (ex. "ISR — Banco do Sistema").
//   2. Extensões → Apps Script → cole este arquivo inteiro.
//   3. Implantar → Nova implantação → tipo "App da Web"
//        · Executar como: você
//        · Quem pode acessar: Qualquer pessoa
//   4. Copie a URL (…/exec) e cole no sistema:
//        site → gestao.html → "⚙ configurar banco central".
//
// ▶ AO ATUALIZAR PARA UMA VERSÃO NOVA (toda vez):
//   1. Cole este arquivo inteiro por cima e salve.
//   2. Implantar → Gerenciar implantações → escolha a implantação
//      cujo ID começa com AKfycbxZeK (termina em 267M0). É ESSA que
//      o site usa. Lápis → Versão: Nova versão → Implantar.
//   3. NÃO crie "Nova implantação": ela ganha outro endereço, e o
//      site continua falando com a versão antiga.
//   Para conferir: abra o endereço …/exec da implantação sem nada
//   depois — a "versao" que aparece tem de ser a de VERSAO_SCRIPT.
// ════════════════════════════════════════════════════════════════

var DB_SHEET = "_SistemaDB";      // dado bruto (não mexer)
var CHUNK = 45000;                // limite seguro por célula

// Carimbo da versão publicada. Abrir o endereço da Conexão sem nenhum
// ?action= devolve este número: é assim que se sabe, olhando, se a
// versão que está no ar é a mesma do arquivo — sem isso, uma publicação
// esquecida parece funcionar até a hora errada.
var VERSAO_SCRIPT = "2026.12.11-d";

// ── A CHAVE DO SISTEMA ───────────────────────────────────────────
//
// Este Web App está publicado para "qualquer pessoa", porque é assim
// que o sistema fala com ele. O problema é que, até agora, QUALQUER
// pessoa mesmo: o endereço estava escrito no JavaScript do site, que
// é público, e quem o lesse lia e escrevia a escola inteira.
//
// Agora quem fala com o sistema é a função base do Netlify, do lado
// do servidor, e ela manda uma chave que o navegador nunca vê.
//
// COMO LIGAR (depois de a função estar no ar e funcionando):
//   1. Apps Script → Configurações do projeto → Propriedades do
//      script → adicionar  ISR_BASE_CHAVE  com uma senha longa.
//   2. A MESMA string em Netlify → Environment variables →
//      ISR_BASE_CHAVE, e Trigger deploy.
//   3. Publicar este script de novo (Implantar → Gerenciar
//      implantações → editar → Nova versão).
//
// Enquanto a propriedade não existir, nada muda: o script aceita como
// sempre aceitou. É isso que permite ligar a chave sem derrubar a
// escola no meio do expediente. Quando ela existir, só passa quem a
// tiver — e aí o caminho antigo, direto do navegador, morre.
//
// As ações do Zapier (novoCadastro, assinaturaEvento, novaAtividade)
// ficam de fora desta exigência: quem chama aquelas é máquina, por
// outro caminho, e trancá-las aqui quebraria as automações.
var ACOES_DO_SISTEMA = {
  sistemaLoad: 1, sistemaSave: 1, acessoConfere: 1, cadastrosPendentes: 1,
  atividadesPendentes: 1, assinaturasPendentes: 1,
  cadastroProcessado: 1, atividadeProcessada: 1, assinaturaProcessada: 1,
  pastasDeGravacao: 1, gravacaoNoYoutube: 1
};
function chaveDoSistema_() {
  try { return PropertiesService.getScriptProperties().getProperty("ISR_BASE_CHAVE") || ""; }
  catch (err) { return ""; }
}
function podePassar_(action, e, body) {
  if (!ACOES_DO_SISTEMA[action]) return true;      // não é ação do sistema
  var esperada = chaveDoSistema_();
  if (!esperada) return true;                       // chave ainda não ligada
  var veio = (body && body.chave) || (e && e.parameter && e.parameter.chave) || "";
  return veio === esperada;
}
var RECUSA_ = { ok: false, error: "chave do sistema ausente ou inválida" };

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || "";
  if (!podePassar_(action, e, null)) return json_(RECUSA_);
  if (action === "sistemaLoad") return json_(sistemaLoad_());
  if (action === "cadastrosPendentes") return json_(cadastrosPendentes_());
  if (action === "systemeContacts") return json_(systemeContacts_(e.parameter.key, e.parameter.limit));
  if (action === "jotform") return json_(jotformProxy_(e.parameter.path, e.parameter.key, e.parameter.base));
  if (action === "atividadesPendentes") return json_(atividadesPendentes_());
  if (action === "assinaturasPendentes") return json_(assinaturasPendentes_());
  if (action === "pastasDeGravacao")
    return json_(pastasDeGravacao_(e.parameter.raiz, e.parameter.pasta));
  if (action === "gravacaoNoYoutube")
    return json_(gravacaoNoYoutube_(e.parameter.arquivo, e.parameter.video, e.parameter.token));
  return json_({ ok: true, servico: "ISR Banco Central", versao: VERSAO_SCRIPT,
    leituras: ["sistemaLoad", "acessoConfere", "cadastrosPendentes", "pastasDeGravacao", "gravacaoNoYoutube",
      "atividadesPendentes", "assinaturasPendentes", "systemeContacts", "jotform"],
    escritas: ["sistemaSave", "novoCadastro", "cadastroProcessado",
      "novaAtividade", "atividadeProcessada", "assinaturaEvento", "assinaturaProcessada"],
    eventosDeAssinatura: ["assinou", "cancelou", "falhou", "pagou"] });
}

function doPost(e) {
  try {
    var body = {};
    try { body = JSON.parse((e && e.postData && e.postData.contents) || "{}"); } catch (err2) {}
    // O Zapier envia formulário (form-encoded), não JSON: os campos chegam
    // em e.parameter. A ação vale dos dois jeitos.
    var action = body.action || (e && e.parameter && e.parameter.action) || "";
    if (!podePassar_(action, e, body)) return json_(RECUSA_);
    if (action === "sistemaSave") return json_(sistemaSave_(body.data || {}));
    if (action === "acessoConfere")
      return json_(acessoConfere_(body.email || (e.parameter && e.parameter.email)));
    if (action === "novoCadastro") return json_(novoCadastro_(body.data || {}));
    if (action === "cadastroProcessado") return json_(cadastroProcessado_(body.id));
    if (action === "novaAtividade")
      return json_(novaAtividade_(body.action ? body : (e.parameter || {})));
    if (action === "atividadeProcessada")
      return json_(atividadeProcessada_(body.id || (e.parameter && e.parameter.id)));
    if (action === "assinaturaEvento") {
      // O systeme manda o corpo DELE, sem os nossos campos: o que a
      // escola controla é a URL. Então o que vier na URL manda, o corpo
      // completa, e o e-mail é procurado no corpo se não vier nomeado.
      var dados = {};
      if (e && e.parameter) for (var kp in e.parameter) dados[kp] = e.parameter[kp];
      for (var kb in body) if (dados[kb] === undefined) dados[kb] = body[kb];
      if (!dados.email) dados.email = acharEmail_(body);
      if (!dados.nome) dados.nome = acharNome_(body);
      return json_(assinaturaEvento_(dados));
    }
    if (action === "assinaturaProcessada")
      return json_(assinaturaProcessada_(body.id || (e.parameter && e.parameter.id)));
    return json_({ ok: false, error: "ação desconhecida" });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

// ── ASSINATURAS (systeme → Zapier → sistema) ─────────────────────
// O Zapier faz um POST quando alguém assina ou cancela no systeme. A
// linha fica guardada aqui e o sistema aplica no próximo puxe: ativa a
// assinatura, ou encerra. Nada é decidido nesta planilha — ela é a
// caixa de entrada, e o sistema é quem sabe o que fazer com o evento.
var ASSIN_SHEET = "Assinaturas recebidas";
var ASSIN_HEAD = ["ID", "Recebido em", "Evento", "Nome", "E-mail", "Valor", "Moeda", "Acesso até", "Processado"];

function assinSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(ASSIN_SHEET);
  if (!sh) {
    sh = ss.insertSheet(ASSIN_SHEET);
    sh.getRange(1, 1, 1, ASSIN_HEAD.length).setValues([ASSIN_HEAD]).setFontWeight("bold");
    return sh;
  }
  // aba criada antes da coluna "Acesso até": abre espaço para ela sem
  // embaralhar o que já foi gravado
  var cab = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0];
  if (cab.length < ASSIN_HEAD.length && String(cab[7] || "") === "Processado") {
    sh.insertColumnBefore(8);
    sh.getRange(1, 1, 1, ASSIN_HEAD.length).setValues([ASSIN_HEAD]).setFontWeight("bold");
  }
  return sh;
}

// O corpo do webhook muda de plataforma para plataforma e de versão
// para versão. Em vez de exigir um formato, o e-mail é procurado onde
// ele estiver: primeiro nas chaves óbvias, depois no que houver dentro.
function acharEmail_(o, prof) {
  prof = prof || 0;
  if (!o || prof > 6) return "";
  if (typeof o === "string") {
    var m = o.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    return m ? m[0].toLowerCase() : "";
  }
  if (typeof o !== "object") return "";
  var obvias = ["email", "e-mail", "mail", "customer_email", "contact_email",
    "customerEmail", "contactEmail"];
  for (var i = 0; i < obvias.length; i++) {
    var v = o[obvias[i]];
    if (typeof v === "string") {
      var mm = v.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
      if (mm) return mm[0].toLowerCase();
    }
  }
  for (var k in o) {
    if (!o.hasOwnProperty(k)) continue;
    var r = acharEmail_(o[k], prof + 1);
    if (r) return r;
  }
  return "";
}
function acharNome_(o, prof) {
  prof = prof || 0;
  if (!o || typeof o !== "object" || prof > 4) return "";
  var inteiro = o.name || o.nome || o.full_name || o.fullName || o.customer_name;
  if (typeof inteiro === "string" && inteiro.trim()) return inteiro.trim();
  var pri = o.first_name || o.firstName || o.primeiro_nome;
  var ult = o.last_name || o.lastName || o.sobrenome;
  if (typeof pri === "string" && pri.trim()) {
    return (pri + " " + (typeof ult === "string" ? ult : "")).trim();
  }
  for (var k in o) {
    if (!o.hasOwnProperty(k)) continue;
    var r = acharNome_(o[k], prof + 1);
    if (r) return r;
  }
  return "";
}

function assinaturaEvento_(p) {
  p = p || {};
  var email = String(p.email || "").trim().toLowerCase();
  if (!email) return { ok: false, error: "sem e-mail" };
  // "assinou" é o padrão: um Zap mal configurado não deve cancelar
  // ninguém por omissão do campo
  var ev = String(p.evento || "assinou").toLowerCase();
  // quatro notícias possíveis. "assinou" é o padrão: um Zap mal
  // configurado não deve cancelar ninguém por omissão do campo.
  if (ev.indexOf("cancel") >= 0 || ev.indexOf("encerr") >= 0) ev = "cancelou";
  else if (ev.indexOf("falh") >= 0 || ev.indexOf("venc") >= 0
    || ev.indexOf("fail") >= 0 || ev.indexOf("past_due") >= 0) ev = "falhou";
  else if (ev.indexOf("pagou") >= 0 || ev.indexOf("paid") >= 0
    || ev.indexOf("recuper") >= 0) ev = "pagou";
  else ev = "assinou";
  var id = "asn" + new Date().getTime() + Math.floor(Math.random() * 1000);
  assinSheet_().appendRow([id, new Date().toISOString(), ev,
    String(p.nome || ""), email, String(p.valor || ""), String(p.moeda || ""),
    String(p.ate || ""), ""]);
  return { ok: true, id: id, evento: ev };
}

function assinaturasPendentes_() {
  var sh = assinSheet_();
  var last = sh.getLastRow();
  if (last < 2) return { ok: true, itens: [] };
  var rows = sh.getRange(2, 1, last - 1, ASSIN_HEAD.length).getValues();
  var itens = [];
  rows.forEach(function (r) {
    if (r[8]) return; // já processado
    itens.push({ id: r[0], recebidoEm: r[1], evento: String(r[2] || ""),
      nome: String(r[3] || ""), email: String(r[4] || ""),
      valor: String(r[5] || ""), moeda: String(r[6] || ""),
      // fim do período já pago, quando o Zap souber dizer: é até quando
      // o acesso dela continua valendo
      ate: r[7] instanceof Date ? Utilities.formatDate(r[7], "UTC", "yyyy-MM-dd") : String(r[7] || "") });
  });
  return { ok: true, itens: itens };
}

function assinaturaProcessada_(id) {
  var sh = assinSheet_();
  var last = sh.getLastRow();
  if (last < 2) return { ok: false, error: "fila vazia" };
  var rows = sh.getRange(2, 1, last - 1, ASSIN_HEAD.length).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (rows[i][0] === id) {
      sh.getRange(i + 2, ASSIN_HEAD.length).setValue(new Date().toISOString());
      return { ok: true };
    }
  }
  return { ok: false, error: "evento não encontrado" };
}

// ── ATIVIDADES DAS ALUNAS (Zapier → sistema) ─────────────────────
// O Zapier faz um POST por resposta do desafio; a linha fica guardada
// aqui e o sistema puxa, casa com a aluna e registra no programa.
var ATIV_SHEET = "Atividades recebidas";
var ATIV_HEAD = ["ID", "Recebido em", "Semana", "Nome", "Campos (JSON)", "Processado"];

function ativSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(ATIV_SHEET);
  if (!sh) {
    sh = ss.insertSheet(ATIV_SHEET);
    sh.getRange(1, 1, 1, ATIV_HEAD.length).setValues([ATIV_HEAD]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}

function novaAtividade_(p) {
  p = p || {};
  var campos = {};
  Object.keys(p).forEach(function (k) { if (k !== "action") campos[k] = p[k]; });
  if (!campos.nome && !campos.semana) return { ok: false, error: "sem nome e sem semana" };
  var id = "atv" + new Date().getTime() + Math.floor(Math.random() * 1000);
  ativSheet_().appendRow([id, new Date().toISOString(),
    String(campos.semana || ""), String(campos.nome || ""), JSON.stringify(campos), ""]);
  return { ok: true, id: id };
}

function atividadesPendentes_() {
  var sh = ativSheet_();
  var last = sh.getLastRow();
  if (last < 2) return { ok: true, itens: [] };
  var rows = sh.getRange(2, 1, last - 1, ATIV_HEAD.length).getValues();
  var itens = [];
  rows.forEach(function (r) {
    if (r[5]) return; // já processada
    var campos = {};
    try { campos = JSON.parse(r[4] || "{}"); } catch (e2) {}
    itens.push({ id: r[0], recebidoEm: r[1], semana: String(r[2] || ""),
      nome: String(r[3] || ""), campos: campos });
  });
  return { ok: true, itens: itens.slice(0, 50) };
}

function atividadeProcessada_(id) {
  if (!id) return { ok: false, error: "sem id" };
  var sh = ativSheet_();
  var last = sh.getLastRow();
  for (var i = 2; i <= last; i++) {
    if (String(sh.getRange(i, 1).getValue()) === String(id)) {
      sh.getRange(i, 6).setValue(new Date().toISOString());
      return { ok: true };
    }
  }
  return { ok: false, error: "não achei a atividade" };
}

// ── CADASTRO ONLINE (link público → CRM) ─────────────────────────
// A pessoa preenche cadastro.html no celular dela; cai na aba
// "Cadastros recebidos" e o sistema puxa e cria o lead sozinho.
var CAD_SHEET = "Cadastros recebidos";
var CAD_HEAD = ["ID", "Recebido em", "Nome", "WhatsApp", "E-mail", "Turma de interesse", "Sinal", "Comprovante", "Processado"];

function cadSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(CAD_SHEET);
  if (!sh) {
    sh = ss.insertSheet(CAD_SHEET);
    sh.getRange(1, 1, 1, CAD_HEAD.length).setValues([CAD_HEAD]).setFontWeight("bold");
  }
  return sh;
}

function novoCadastro_(d) {
  if (!d.nome || !d.whatsapp) return { ok: false, error: "nome e WhatsApp são obrigatórios" };
  var sh = cadSheet_();
  var id = "cad" + new Date().getTime();
  sh.appendRow([id, new Date().toISOString(), String(d.nome), String(d.whatsapp),
    String(d.email || ""), String(d.turmaInteresse || ""), String(d.sinal || ""),
    String(d.comprovante || ""), ""]);
  return { ok: true, id: id };
}

function cadastrosPendentes_() {
  var sh = cadSheet_();
  var vals = sh.getDataRange().getValues();
  var itens = [];
  for (var i = 1; i < vals.length; i++) {
    if (String(vals[i][8]) === "sim") continue;
    itens.push({ id: vals[i][0], nome: vals[i][2], whatsapp: String(vals[i][3]),
      email: vals[i][4], turmaInteresse: vals[i][5], sinal: vals[i][6], comprovante: vals[i][7] });
  }
  return { ok: true, itens: itens };
}

function cadastroProcessado_(id) {
  var sh = cadSheet_();
  var vals = sh.getDataRange().getValues();
  for (var i = 1; i < vals.length; i++) {
    if (vals[i][0] === id) { sh.getRange(i + 1, 9).setValue("sim"); return { ok: true }; }
  }
  return { ok: false, error: "cadastro não encontrado" };
}

// ── SALVAR: dado bruto + carimbo legível ─────────────────────────
function sistemaSave_(data) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var texto = JSON.stringify(data);

  // 1) dado bruto em pedaços (célula tem limite de 50k caracteres)
  var db = ss.getSheetByName(DB_SHEET) || ss.insertSheet(DB_SHEET);
  db.clearContents();
  db.getRange(1, 1).setValue("NÃO EDITAR — banco do Sistema da Escola ISR. Backup legível nas abas 'Backup · …'");
  var linha = 2;
  for (var i = 0; i < texto.length; i += CHUNK) {
    db.getRange(linha++, 1).setValue(texto.substring(i, i + CHUNK));
  }

  // 2) carimbo legível
  carimboPessoas_(ss, data.pessoas || []);
  carimboCustos_(ss, data.custos || []);
  carimboLancamentos_(ss, data.lancamentos || []);
  carimboFinanceiro_(ss, data);
  var meta = ss.getSheetByName("Backup · Info") || ss.insertSheet("Backup · Info");
  meta.clearContents();
  meta.getRange(1, 1, 3, 2).setValues([
    ["Último salvamento", data.atualizadoEm || new Date().toISOString()],
    ["Salvo por", data.por || "—"],
    ["Pessoas no sistema", (data.pessoas || []).length]
  ]);

  return { ok: true, salvoEm: new Date().toISOString() };
}

function carimboPessoas_(ss, pessoas) {
  var sh = ss.getSheetByName("Backup · Pessoas") || ss.insertSheet("Backup · Pessoas");
  sh.clearContents();
  var head = ["Nome", "Status", "Estágio", "WhatsApp", "E-mail", "Turma", "Professora", "Nível",
    "Canal de origem", "Entrou em", "Aluna desde", "Contrato", "Parcela", "Venc.", "Parcelas pagas",
    "Motivo de perda", "Última atividade"];
  var rows = [head];
  pessoas.forEach(function (p) {
    var c = (p.contratos && p.contratos[0]) || {};
    var pagas = (c.meses || []).filter(function (m) { return m.pago; }).length;
    var ult = (p.historico && p.historico.length) ? p.historico[p.historico.length - 1] : null;
    rows.push([
      p.nome || "", p.status || "", p.estagio || "", p.whatsapp || "", p.email || "",
      p.turma || "", p.professora || "", p.nivel || "",
      (p.origem && p.origem.canal) || "", p.entrouEm || "", p.desde || "",
      c.tipo ? (c.tipo + " · " + (c.ciclos || "")) : "", c.parcelaValor || "",
      c.vencDia !== undefined ? String(c.vencDia) : "",
      (c.meses && c.meses.length) ? (pagas + "/" + c.meses.length) : "",
      p.motivoPerda || "",
      ult ? (ult.data + " · " + ult.texto) : ""
    ]);
  });
  sh.getRange(1, 1, rows.length, head.length).setValues(rows);
  sh.getRange(1, 1, 1, head.length).setFontWeight("bold");
}

function carimboCustos_(ss, custos) {
  var sh = ss.getSheetByName("Backup · Custos") || ss.insertSheet("Backup · Custos");
  sh.clearContents();
  var rows = [["Custo", "Categoria", "Moeda", "Valor mensal"]];
  custos.forEach(function (c) {
    rows.push([c.nome || "", c.categoria || "outros", c.moeda || "", c.valor || 0]);
  });
  sh.getRange(1, 1, rows.length, 4).setValues(rows);
  sh.getRange(1, 1, 1, 4).setFontWeight("bold");
}

// Lançamentos avulsos: o que foi específico de cada mês (o notebook novo,
// a contadora, um workshop). É o histórico que o extrato do banco alimenta.
function carimboLancamentos_(ss, lancamentos) {
  var sh = ss.getSheetByName("Backup · Lançamentos") || ss.insertSheet("Backup · Lançamentos");
  sh.clearContents();
  var rows = [["Data", "Mês", "Tipo", "Categoria", "Descrição", "Moeda", "Valor"]];
  lancamentos.slice().sort(function (a, b) { return (a.data || "") < (b.data || "") ? 1 : -1; })
    .forEach(function (l) {
      rows.push([l.data || "", (l.data || "").slice(0, 7), l.tipo || "", l.categoria || "",
        l.descricao || "", l.moeda || "", l.valor || 0]);
    });
  sh.getRange(1, 1, rows.length, 7).setValues(rows);
  sh.getRange(1, 1, 1, 7).setFontWeight("bold");
}

// Fechamento mês a mês: entrou, saiu, sobrou e meta — por moeda, sem somar
// R$ com €. É o que a contadora e a reunião de terça leem.
function carimboFinanceiro_(ss, data) {
  var sh = ss.getSheetByName("Backup · Financeiro") || ss.insertSheet("Backup · Financeiro");
  sh.clearContents();

  var metas = data.metas || {};
  var metaBase = metas.faturamento || {};
  var metaMes = metas.faturamentoMes || {};
  var fixos = { "R$": 0, "€": 0 };
  (data.custos || []).forEach(function (c) { fixos[c.moeda] = (fixos[c.moeda] || 0) + (c.valor || 0); });
  (data.equipe || []).forEach(function (e) {
    if (e.valorTipo === "mensal" && e.valor > 0)
      fixos[e.moeda || "R$"] = (fixos[e.moeda || "R$"] || 0) + e.valor;
  });

  var meses = {};
  var toca = function (key) {
    if (!meses[key]) meses[key] = { rec: { "R$": 0, "€": 0 }, abr: { "R$": 0, "€": 0 },
      sai: { "R$": 0, "€": 0 } };
    return meses[key];
  };
  (data.pessoas || []).forEach(function (p) {
    (p.contratos || []).forEach(function (c) {
      var moeda = c.moeda || p.moeda || "R$";
      (c.meses || []).forEach(function (m) {
        if (!m.key || !m.valor) return;
        var v = Number(String(m.valor).replace(/[^0-9,.-]/g, "").replace(/\./g, "").replace(",", ".")) || 0;
        var alvo = toca(m.key);
        if (m.pago) alvo.rec[moeda] += v; else alvo.abr[moeda] += v;
      });
    });
  });
  (data.lancamentos || []).forEach(function (l) {
    var key = (l.data || "").slice(0, 7);
    if (!key) return;
    var alvo = toca(key);
    if (l.tipo === "entrada") alvo.rec[l.moeda] += (l.valor || 0);
    else alvo.sai[l.moeda] += (l.valor || 0);
  });

  var keys = Object.keys(meses).sort().reverse();
  var rows = [["Mês", "Entrou R$", "Entrou €", "A receber R$", "A receber €",
    "Saiu R$", "Saiu €", "Sobrou R$", "Sobrou €", "Meta R$", "Meta €"]];
  keys.forEach(function (k) {
    var m = meses[k];
    var saiBRL = m.sai["R$"] + fixos["R$"], saiEUR = m.sai["€"] + fixos["€"];
    var ov = metaMes[k] || {};
    rows.push([k,
      m.rec["R$"], m.rec["€"], m.abr["R$"], m.abr["€"],
      saiBRL, saiEUR, m.rec["R$"] - saiBRL, m.rec["€"] - saiEUR,
      ov["R$"] != null ? ov["R$"] : (metaBase["R$"] || 0),
      ov["€"] != null ? ov["€"] : (metaBase["€"] || 0)]);
  });
  sh.getRange(1, 1, rows.length, 11).setValues(rows);
  sh.getRange(1, 1, 1, 11).setFontWeight("bold");
}

// ── CARREGAR ─────────────────────────────────────────────────────
function sistemaLoad_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var db = ss.getSheetByName(DB_SHEET);
  if (!db) return { ok: true, data: null };
  var vals = db.getDataRange().getValues();
  var texto = "";
  for (var i = 1; i < vals.length; i++) texto += (vals[i][0] || "");
  if (!texto) return { ok: true, data: null };
  try { return { ok: true, data: JSON.parse(texto) }; }
  catch (e) { return { ok: false, error: "banco corrompido: " + e }; }
}

// ── SÓ O QUE A PORTA PRECISA SABER ───────────────────────────────
//
// Para conferir quem pode convidar e se um e-mail é de aluna, o site
// baixava o banco INTEIRO — megabytes — e a função do Netlify morre
// aos 10 segundos de espera. Conforme a escola cresceu, o convite
// passou a falhar sem que nada mais falhasse.
//
// Esta ação responde duas coisas e nada mais: a lista de quem é da
// equipe, com os papéis, e a ficha de UM e-mail, reduzida ao que
// decide acesso. A leitura da planilha é a mesma; o que encolhe é a
// resposta, que é onde estava a espera.
function acessoConfere_(email) {
  var r = sistemaLoad_();
  if (!r.ok) return r;
  var d = r.data || {};
  var equipe = [];
  (d.equipe || []).forEach(function (x) {
    if (!x || x.apagado) return;
    var mail = String(x.email || "").trim().toLowerCase();
    if (!mail) return;
    equipe.push({ email: mail, papeis: x.papeis || [], perfil: x.perfil || "" });
  });
  var alvo = String(email || "").trim().toLowerCase();
  var pessoa = null;
  if (alvo) {
    var achada = null;
    (d.pessoas || []).forEach(function (x) {
      if (achada || !x || x.apagado) return;
      if (String(x.email || "").trim().toLowerCase() === alvo) achada = x;
    });
    if (achada) {
      pessoa = { status: achada.status || "", turma: achada.turma || "",
        particular: !!achada.particular,
        assinatura: achada.assinatura ? { ativa: !!achada.assinatura.ativa } : null };
    }
  }
  return { ok: true, data: { equipe: equipe, pessoa: pessoa } };
}

// ── HELPER ───────────────────────────────────────────────────────
// ── AS PASTAS DE GRAVAÇÃO DO DRIVE ───────────────────────────────
//
// O Meet grava cada turma numa pasta, e todas moram juntas na pasta
// "Google Meet". O site precisava ler o que tem dentro delas para
// publicar as gravações sozinho, e tentou com uma chave de API do
// Google: o Google recusa ("insufficientFilePermissions"), porque uma
// chave só lista pasta PÚBLICA na busca, e as pastas da escola são
// "qualquer pessoa com o link" — o certo para elas.
//
// Este script roda com a conta de quem o publicou, que já enxerga as
// pastas. Ele só LÊ: nomes, ids e o endereço de cada arquivo.
//
//   ?action=pastasDeGravacao&raiz=<id>   as pastas dentro da raiz,
//                                        cada uma com os arquivos
//   ?action=pastasDeGravacao&pasta=<id>  os arquivos de uma pasta só
// Gravação que já foi para o YouTube sai com o link do YouTube: o
// player dele toca em qualquer navegador, e o do Drive não.
function arquivosDaPasta_(pasta) {
  var out = [], it = pasta.getFiles();
  while (it.hasNext()) {
    var f = it.next();
    var drive = "https://drive.google.com/file/d/" + f.getId() + "/view";
    var yt = videoNoYoutube_(f.getId());
    out.push({ id: f.getId(), nome: String(f.getName() || "").trim(),
      tipo: f.getMimeType() || "", drive: drive, youtube: yt || "",
      link: yt ? "https://www.youtube.com/watch?v=" + yt : drive });
  }
  return out;
}
function pastasDeGravacao_(raiz, pasta) {
  try {
    if (pasta) {
      return { ok: true, pasta: pasta, arquivos: arquivosDaPasta_(DriveApp.getFolderById(pasta)) };
    }
    if (!raiz) return { ok: false, error: "falta a pasta" };
    var pastas = [], it = DriveApp.getFolderById(raiz).getFolders();
    while (it.hasNext()) {
      var p = it.next();
      pastas.push({ id: p.getId(), nome: String(p.getName() || "").trim(),
        arquivos: arquivosDaPasta_(p) });
    }
    return { ok: true, raiz: raiz, pastas: pastas };
  } catch (err) {
    return { ok: false, error: "o Drive recusou: " + String(err && err.message || err) };
  }
}

// Rode esta função UMA vez no editor (selecione-a e clique em
// Executar): o Google pede a autorização de leitura do Drive, e o
// registro de execução mostra quantas pastas e gravações ele achou.
function testarPastasDeGravacao() {
  var r = pastasDeGravacao_("1av0WtcGavGwWoCjHrh0XbDh7YUiump9y", "");
  if (!r.ok) { Logger.log(r.error); return; }
  r.pastas.forEach(function (p) { Logger.log(p.nome + " · " + p.arquivos.length + " arquivo(s)"); });
  Logger.log(r.pastas.length + " pasta(s) na pasta Google Meet.");
}

// ── AS GRAVAÇÕES VÃO PARA O YOUTUBE ──────────────────────────────
//
// O player do Drive embutido na página não toca em muitos navegadores
// ("Não foi possível carregar o vídeo"). O do YouTube toca em todos.
// Então cada gravação deste ciclo nas pastas das turmas vai também
// para o canal da escola no YouTube, como NÃO LISTADO (só abre com o
// link; não aparece no canal nem nas buscas):
//
//   1. De hora em hora, enviarGravacoesAoYoutube() acha as gravações
//      que ainda não estão lá e manda cada uma à automação do Zapier
//      "ISR · Gravações do Drive para o YouTube", com um código de uso
//      único.
//   2. O Zapier sobe o vídeo e devolve o código dele ao site, que o
//      repassa aqui (?action=gravacaoNoYoutube), com a chave.
//   3. Daí em diante a lista das pastas sai com o link do YouTube.
//
// COMO LIGAR (uma vez só):
//   1. Configurações do projeto → Propriedades do script → adicionar
//      ISR_YOUTUBE_GANCHO com o endereço do Zapier (o repositório é
//      público, por isso o endereço não fica escrito aqui).
//   2. Publicar uma nova versão (Implantar → Gerenciar implantações →
//      editar → Nova versão).
//   3. No editor, escolher instalarEnvioAoYoutube e clicar Executar.
//      Ele liga o relógio de hora em hora e já faz a primeira rodada.
var PASTA_GERAL_GRAVACOES_ = "1av0WtcGavGwWoCjHrh0XbDh7YUiump9y";
// só as gravações deste ciclo: as de antes não vão para o YouTube
var YT_DESDE_ = "2026-10-19";
// quantas gravações por rodada (cada uma tem quase 1 GB)
var YT_POR_RODADA_ = 4;
// pedido sem resposta depois disso é mandado de novo
var YT_ESPERA_HORAS_ = 12;
// a primeira, subida à mão no teste de 11/12
var YT_JA_NO_YOUTUBE_ = { "1BLJLCET_w6BG6lY3WP_dt8WAL1RBKcuI": "m5Mmliy6TD8" };

function videoNoYoutube_(idArquivo) {
  try {
    var v = PropertiesService.getScriptProperties().getProperty("yt:" + idArquivo);
    if (v) return v;
  } catch (err) {}
  return YT_JA_NO_YOUTUBE_[idArquivo] || "";
}
// pasta de clube tem "Club" no nome ("CLUB Pronunciation Club - T.
// Gabriela Souza (recurring)", "[ISR] Conversation Club - With Luana").
// Os encontros dos clubes também vão para o YouTube.
function ehPastaDeClube_(nome) {
  return /\bclubs?\b|\bclube/i.test(String(nome || ""));
}
// pasta de turma tem dia e horário no nome ("MON 7h BR| 11h NL");
// clube, aula particular e nivelamento ficam de fora
function ehPastaDeTurma_(nome) {
  var t = String(nome || "");
  return /\b(MON|TUE|WED|THU|FRI|SAT|SUN)\b/i.test(t)
    && /\d{1,2}\s*h(\d{2})?\s*(BR|NL)\b/i.test(t);
}
function tituloNoYoutube_(nome) {
  var t = String(nome || "").trim()
    .replace(/\s*[–-]\s*Recording\s*$/i, "")
    .replace(/\s+GMT[+-]\d{2}:\d{2}/i, "")
    .replace(/\s+/g, " ");
  return t.slice(0, 100);
}
function enviarGravacoesAoYoutube() {
  var props = PropertiesService.getScriptProperties();
  var gancho = props.getProperty("ISR_YOUTUBE_GANCHO") || "";
  if (!/^https:\/\/hooks\.zapier\.com\//.test(gancho)) {
    Logger.log("Falta a propriedade ISR_YOUTUBE_GANCHO com o endereço do Zapier.");
    return { ok: false, error: "falta o endereço do Zapier (ISR_YOUTUBE_GANCHO)" };
  }
  var trava = LockService.getScriptLock();
  if (!trava.tryLock(5000)) return { ok: false, error: "outra rodada em andamento" };
  try {
    var desde = new Date(YT_DESDE_ + "T00:00:00-03:00").getTime();
    var agora = Date.now();
    var fila = [], jaLa = 0, esperando = 0;
    var it = DriveApp.getFolderById(PASTA_GERAL_GRAVACOES_).getFolders();
    while (it.hasNext()) {
      var pasta = it.next();
      if (!ehPastaDeTurma_(pasta.getName()) && !ehPastaDeClube_(pasta.getName())) continue;
      var fs = pasta.getFiles();
      while (fs.hasNext()) {
        var f = fs.next();
        if (String(f.getMimeType() || "").indexOf("video/") !== 0) continue;
        var criado = f.getDateCreated().getTime();
        if (criado < desde) continue;
        if (videoNoYoutube_(f.getId())) { jaLa++; continue; }
        var ped = props.getProperty("ytpedido:" + f.getId());
        if (ped) {
          var pj = null;
          try { pj = JSON.parse(ped); } catch (err) {}
          if (pj && agora - pj.em < YT_ESPERA_HORAS_ * 3600 * 1000) { esperando++; continue; }
        }
        fila.push({ arquivo: f, criado: criado });
      }
    }
    // as mais antigas primeiro: a aula 1 antes da aula 2
    fila.sort(function (a, b) { return a.criado - b.criado; });
    var enviados = [], falhas = [];
    fila.slice(0, YT_POR_RODADA_).forEach(function (x) {
      var f = x.arquivo, nome = String(f.getName() || "").trim();
      var token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "");
      var r = UrlFetchApp.fetch(gancho, {
        method: "post", contentType: "application/json", muteHttpExceptions: true,
        payload: JSON.stringify({ arquivo: f.getId(), titulo: tituloNoYoutube_(nome),
          descricao: "Gravação da aula em grupo do Inglês sem Roteiro: " + nome
            + ". Vídeo não listado, só para as alunas da turma.",
          gravadaEm: new Date(x.criado).toISOString(), token: token })
      });
      if (r.getResponseCode() < 300) {
        props.setProperty("ytpedido:" + f.getId(), JSON.stringify({ token: token, em: agora }));
        enviados.push(nome);
      } else {
        falhas.push(nome + " (" + r.getResponseCode() + ")");
      }
    });
    var trocadas = 0;
    try { trocadas = trocarLinksNoBanco_(videosJaNoYoutube_()); } catch (err) {}
    var out = { ok: true, enviados: enviados, falhas: falhas, jaNoYoutube: jaLa,
      esperandoOYoutube: esperando, aindaNaFila: fila.length - enviados.length - falhas.length,
      linksTrocadosNoSistema: trocadas };
    Logger.log(JSON.stringify(out));
    return out;
  } finally {
    trava.releaseLock();
  }
}
// O Zapier devolve (pelo site, com a chave): guarda o vídeo do arquivo,
// mas só se o código de uso único for o que foi mandado com ele.
function gravacaoNoYoutube_(arquivo, video, token) {
  arquivo = String(arquivo || ""); video = String(video || ""); token = String(token || "");
  if (!/^[A-Za-z0-9_-]{20,}$/.test(arquivo) || !/^[A-Za-z0-9_-]{11}$/.test(video))
    return { ok: false, error: "pedido incompleto" };
  var props = PropertiesService.getScriptProperties();
  var ped = props.getProperty("ytpedido:" + arquivo);
  var pj = null;
  try { pj = ped ? JSON.parse(ped) : null; } catch (err) {}
  if (!pj || !token || pj.token !== token) return { ok: false, error: "código de uso único não confere" };
  props.setProperty("yt:" + arquivo, video);
  props.deleteProperty("ytpedido:" + arquivo);
  var trocadas = 0;
  try { trocadas = trocarLinkNasGravacoes_(arquivo, video); } catch (err) {}
  return { ok: true, arquivo: arquivo, video: video, trocadas: trocadas };
}
// O vídeo chegou ao YouTube: toda aula que ainda aponta para o arquivo
// do Drive passa a apontar para o YouTube, aqui mesmo no banco — sem
// esperar alguém da equipe abrir a tela de Gravações. O carimbo novo
// faz a troca vencer a mesclagem em todo aparelho.
function trocarLinkNasGravacoes_(arquivo, video) {
  var trava = LockService.getScriptLock();
  if (!trava.tryLock(20000)) return 0;
  try {
    var mapa = {};
    mapa[arquivo] = video;
    return trocarLinksNoBanco_(mapa);
  } finally { trava.releaseLock(); }
}
// Todo arquivo que já tem vídeo no YouTube (os guardados nas
// propriedades e os da lista fixa). É a rede de proteção da rodada de
// hora em hora: pega o que subiu antes desta versão do script e o que
// a equipe colou de novo com o link do Drive.
function videosJaNoYoutube_() {
  var mapa = {};
  Object.keys(YT_JA_NO_YOUTUBE_).forEach(function (k) { mapa[k] = YT_JA_NO_YOUTUBE_[k]; });
  try {
    var todas = PropertiesService.getScriptProperties().getProperties();
    Object.keys(todas).forEach(function (k) {
      if (k.indexOf("yt:") === 0 && todas[k]) mapa[k.slice(3)] = todas[k];
    });
  } catch (err) {}
  return mapa;
}
// Sem trava: quem chama já está com ela.
function trocarLinksNoBanco_(mapa) {
  var ids = Object.keys(mapa || {}).filter(function (k) {
    return /^[A-Za-z0-9_-]{20,}$/.test(k) && /^[A-Za-z0-9_-]{11}$/.test(String(mapa[k] || ""));
  });
  if (!ids.length) return 0;
  var r = sistemaLoad_();
  if (!r.ok || !r.data) return 0;
  var data = r.data;
  var agora = Date.now(), n = 0;
  (data.gravacoes || []).forEach(function (g) {
    if (!g || g.apagado) return;
    var link = String(g.link || "");
    if (!link || /youtu/.test(link)) return;
    var arq = ids.filter(function (k) { return link.indexOf(k) >= 0; })[0];
    if (!arq) return;
    g.link = "https://www.youtube.com/watch?v=" + mapa[arq];
    var velho = parseInt(g._v, 10) || 0;
    g._v = agora > velho ? agora : velho + 1;
    n++;
  });
  if (n) {
    data.atualizadoEm = new Date().toISOString();
    data.por = "YouTube (automático)";
    sistemaSave_(data);
  }
  return n;
}
// Rode UMA vez no editor: liga o relógio de hora em hora (sem
// duplicar) e já faz a primeira rodada. O registro de execução mostra
// o que foi mandado.
function instalarEnvioAoYoutube() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "enviarGravacoesAoYoutube") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("enviarGravacoesAoYoutube").timeBased().everyHours(1).create();
  enviarGravacoesAoYoutube();
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ── SYSTEME.IO (leads dos funis → CRM) ───────────────────────────
// O navegador não consegue falar direto com a API do systeme (CORS);
// este script busca os contatos e devolve para o app. A chave de API
// vem do app a cada chamada e NÃO fica gravada aqui.
// ── JOTFORM (inscrições dos funis → CRM) ─────────────────────────
// Alguns navegadores bloqueiam a chamada direta do app à API do
// Jotform (CORS). Este script busca no lugar do navegador e devolve a
// mesma resposta. A chave vem do app a cada chamada e NÃO fica aqui.
function jotformProxy_(path, key, base) {
  if (!key) return { ok: false, error: "sem chave de API" };
  if (!path || path.charAt(0) !== "/") return { ok: false, error: "caminho inválido" };
  var b = base === "eu" ? "https://eu-api.jotform.com" : "https://api.jotform.com";
  try {
    var sep = path.indexOf("?") >= 0 ? "&" : "?";
    var r = UrlFetchApp.fetch(b + path + sep + "apiKey=" + encodeURIComponent(key),
      { muteHttpExceptions: true });
    var d = JSON.parse(r.getContentText());
    if (!d || d.responseCode !== 200)
      return { ok: false, error: (d && d.message) || ("o Jotform respondeu " + r.getResponseCode()) };
    return { ok: true, data: d };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

function systemeContacts_(key, limit) {
  if (!key) return { ok: false, error: "sem chave de API" };
  try {
    var n = parseInt(limit, 10) || 100;
    var r = UrlFetchApp.fetch("https://api.systeme.io/api/contacts?limit=" + n,
      { headers: { "X-API-Key": key }, muteHttpExceptions: true });
    if (r.getResponseCode() === 401) return { ok: false, error: "chave de API inválida" };
    if (r.getResponseCode() !== 200)
      return { ok: false, error: "o systeme respondeu " + r.getResponseCode() };
    var d = JSON.parse(r.getContentText());
    return { ok: true, items: d.items || [] };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

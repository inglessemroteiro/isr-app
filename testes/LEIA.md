# As suítes de tela

Os `verificar-*.js` da raiz conferem o código: linguagem, jargão, chaves
de armazenamento, cores, redirecionamentos. O que eles não alcançam é a
tela montada — se o nível do clube chega ao cartão da aluna, se o herói
do painel está nas medidas do desenho, se a professora não vê o botão
que é da coordenação. É isso que estas suítes abrem num navegador de
verdade e conferem.

Elas moravam numa pasta temporária fora do repositório e se perderam na
primeira vez que a máquina foi recriada. Agora moram aqui.

## Como rodar

Primeiro sobe o servidor na raiz do projeto:

    node_modules/.bin/http-server -p 8899 -s .

Depois, uma suíte por vez:

    node testes/clube-catalogo.js

O navegador e o React vêm de `testes/preparar.js`, que acha o Chromium
onde ele estiver instalado e serve as cópias locais do React para as
telas `.dc.html` — elas carregam o React de um CDN que o ambiente de
teste não alcança.

Se o React ainda não estiver baixado:

    npm --prefix testes install

## O que cada suíte guarda

- `folha-extrato.js` — a folha por extrato: R$ 85 por aula, fixo de
  R$ 300 e o valor mensal da outra função (Comercial), mais os ajustes;
  o texto do WhatsApp no formato da operação; aprovar → reabrir →
  aprovar → marcar como paga; nada trava a aprovação; cada data do
  extrato abre "Cancelar aula", "Remarcar para outro dia" e "Outra
  professora deu a aula", com Desfazer; a chamada não mexe na folha; no
  celular nada passa de 390 px.
- `aula-marcada-conta.js` — de dezembro de 2026 em diante toda aula
  marcada na agenda conta na folha, sem ninguém registrar nada e sem
  depender da chamada; só as exceções mudam a conta (cancelada sai,
  remarcada conta na data nova, outra professora deu → paga quem deu);
  registros antigos continuam legíveis; a aula particular conta pelo
  horário da ficha (série marcada ou horário fixo), e sem horário
  aparece como "sem horário no cadastro" e conta zero; salvar chamada
  não muda nenhum extrato; no Painel e na Turma, o discreto "Cancelar,
  remarcar ou substituir" com Cancelada / Remarcada para dd/mm / Dada
  por <nome> e Desfazer; nenhuma tela fala em ponto; 390 px cabe.
- `grade-e-substituicao.js` — a aba Chamadas da turma é uma grade
  (alunas × aulas do ciclo) em que P, A, F e J se marcam direto, e a
  data se troca também para trás; no Painel, os pedidos de
  substituição das colegas aparecem com "Aceitar".
- `senha-provisoria.js` — a senha provisória, para quando o link do
  e-mail não chega: só gestora, operação e comercial geram (senha de
  quem é da Equipe, só a gestora), só para e-mail que está numa ficha
  da escola; cada senha é sorteada e a conta sai marcada para troca;
  a troca vale só para a própria conta e recusa a provisória; em
  aluna.html e gestao.html quem entra com ela para na tela de troca
  antes de a sessão ser guardada; e a ficha mostra a senha com a
  mensagem pronta para o WhatsApp.
- `clube-catalogo.js` — o catálogo "Todos os clubes" da aluna pelo
  arquivo `handoff/aluna/04 Clubs.md`: o nível de cada clube, o emoji,
  as três linhas de informação, e a trava que não deixa publicar clube
  sem nível escolhido.
- `aluna-home.js` — a Home pelo arquivo `handoff/aluna/01 Home.md`: a
  sala que só abre no dia da aula, os itens da semana (sem a revisão
  do dia, que saiu), o texto da Gabi no cartão da biblioteca, e a
  varredura que não deixa voltar nenhum recado de obra às telas da
  aluna.
- `sessao-portao.js` — o portão `aluna.html`: a entrada por link, sem
  senha, como porta da frente; o convite aceito sozinho; o link que
  só abre a tela de senha para quem pediu a troca; e a sessão do
  Netlify Identity guardada, chegando às funções no cabeçalho e saindo
  do aparelho quando a pessoa volta.
- `criar-o-proprio-acesso.js` — a aluna criando o acesso dela. O
  /recover do Identity só manda e-mail para conta que existe, e
  responde "ok" de qualquer jeito: quem nunca foi convidada pedia o
  link e esperava para sempre. A suíte roda a função do Netlify
  direto em Node, com a base e o Identity respondidos ali, e guarda a
  regra de quem pode criar acesso — aluna com turma ou produto sim;
  lead, ex-aluna, sem turma e e-mail de fora não; e a resposta é a
  mesma para todos, para a tela não contar quem estuda na escola.
  Guarda também que criar o acesso NÃO duplica nada — a conta do
  Identity é identificada pelo e-mail, e a função nunca cria pessoa —
  e que quem pode convidar sai da Equipe da escola, não de uma
  segunda lista escrita à mão nas variáveis do Netlify.
- `guia-em-pdf.js` — o guia do professor trazido de um PDF, na tela
  Programas: o arquivo é lido no próprio navegador, o cabeçalho dá o
  projeto e o nível, cada "Session N — Título" vira uma sessão com
  objetivo e as seis fases com o tempo de cada uma, e o que foi lido
  cai na mesma caixa de texto do formato da casa — para conferir e
  completar antes de gravar. O material do teste é um PDF de duas
  sessões em `testes/materiais/`.
- `sem-caderno.js` — a escola não tem caderno (dez/2026): no plano da
  turma não há Começar nem Encerrar aula, mesmo com registro antigo de
  aula aberta; o roteiro não pede pergunta para o caderno; no app da
  aluna, #notebook cai no início.
- `pilha-de-quem-chegou.js` — a pilha de chamadas de quem acabou de
  chegar na turma. A aula é de quem está na turma hoje, e quem assume
  herdava tudo o que ficou para trás. A data em que a professora
  passou a ser daquela turma, carimbada na troca e corrigível na tela
  de Turmas — e o herói do painel de volta à próxima aula, como no V5.
- `contatos-colados.js` — o e-mail colado na tela Importar que sumia
  sem avisar: nome e e-mail separados por um espaço só viravam uma
  célula, descartada como linha torta e em silêncio. Agora são lidos
  como duas colunas, e a linha que não dá para ler aparece na
  conferência com o que fazer a respeito.
- `sync-pendente.js` — o que foi gravado e não subiu. Toda gravação
  espera 1,5 s para agrupar edições, e nada forçava o envio quando a
  aba fechava: publicar um clube e sair deixava a alteração só no
  aparelho, em silêncio. A marca de pendente, o envio quando a página
  sai de vista, e o envio quando ela abre carregando a marca.
- `clube-dois-donos.js` — o clube é escrito por duas pessoas: quem o
  conduz mexe no cadastro, as alunas entram e saem. O sync mesclava o
  registro inteiro pelo carimbo mais novo, e uma metade apagava a
  outra. Aqui cada metade tem o seu carimbo, e a suíte guarda as duas
  perdas: a inscrita que sumia quando a professora salvava, e as
  datas que voltavam atrás quando a aluna entrava.
- `senha-da-aluna.js` — a senha definida de dentro do app, com a
  sessão aberta: é a saída para quando o link de entrada não chega.
  No lugar de um link para o portão que, com sessão, devolvia a aluna
  ao app sem fazer nada.
- `ficha-diz-que-falta.js` — quando o sistema pede o que a ficha já
  tem: o CPF, o RG e o endereço que a importação do Slack guardava
  num lugar que ninguém lê, o resgate deles, o editor da ficha
  mostrando o valor em vez de uma sugestão cinza, e o id repetido que
  fazia uma aluna responder pela situação de outra.
- `convite-recusado.js` — o que a escola lê quando o convite não sai:
  a resposta da função do Netlify traduzida para a tela, o caminho de
  entrar de novo quando a sessão venceu, o lote que para na primeira
  recusa, e as duas telas sem "Netlify Identity" nem "criar senha".
- `clube-quem-conduz.js` — quem conduz o clube, na tela Clubes: a
  lista sai dos papéis da Equipe, o nome que já está no clube não some
  da lista por não ter papel, e clube novo não escolhe sozinho.
- `acesso-aluna.js` — quem consegue entrar no app: as três coisas que
  têm de estar de pé (e-mail, convite, turma ou produto), o chip "Sem
  acesso", o botão de convidar em cada linha, o convite em lote e o
  e-mail do convite em português.
- `programas.js` — o repositório de programas da escola: a migração
  do que já existia, criar, duplicar e arquivar, a escolha do
  programa na turma e na aluna particular, e a importação por texto —
  inclusive conferindo que `programas/26-2.txt`, com os programas
  reais da escola, é entendido inteiro.
- `loja-conta.js` — a Loja de milhas e a Conta pelos arquivos
  `handoff/aluna/07 Shop.md` e `08 Account.md`: a vitrine em grade, os
  três estados do botão de resgate, o resgate em duas etapas, as
  páginas numeradas das trocas e os três cartões da Conta.
- `drive-diz-o-motivo.js` — quando o Google recusa a leitura do Drive,
  a mensagem diz o motivo de verdade (chave limitada a sites, Drive API
  desligada ou fora das restrições da chave, chave inválida, pasta não
  encontrada) em vez de mandar sempre conferir o compartilhamento; e,
  com o banco central configurado, a leitura passa por ele (o Apps
  Script, com a conta da escola), pedindo a versão nova do script
  quando a que está no ar ainda não sabe ler as pastas.
- `gravacoes-automaticas.js` — as gravações entram sozinhas: abrir a
  tela de Gravações lê a pasta geral do Drive (com a sessão da pessoa),
  acha a pasta de cada turma pelo dia e horário no nome, publica o que
  é novo sem trocar o que já tem, ignora clube, aula particular e
  arquivo de outro ciclo, troca o endereço de pasta colado no lugar
  do vídeo, troca o link do Drive pelo do YouTube quando o mesmo
  arquivo já foi para lá (sem mexer no que foi colado à mão), e a
  lista mostra só as turmas com pasta.
- `gravacoes-em-segundo-plano.js` — a gravação chega à aluna sem
  ninguém abrir a tela de Gravações: qualquer tela da equipe confere as
  pastas do Drive sozinha (com a sessão da pessoa), publica o que é
  novo, troca o link do Drive pelo do YouTube, e não pede o Drive outra
  vez dentro da mesma hora.
- `gravacoes-dos-clubes.js` — a pasta do clube no Drive acha o clube
  pelo nome, abrir Gravações publica os encontros gravados (sem os de
  outro ciclo e sem repetir), a aluna do clube assiste na página do
  clube e troca de encontro na lista; na área da aluna o F5 fica na
  tela aberta e o "voltar" volta uma tela; e a barra solta no fim do
  título da sessão sai.
- `gravacao-no-youtube-funcao.js` — a função que recebe o aviso do
  Zapier não dá sucesso falso quando o banco central está numa versão
  antiga (responde 503 com a versão dele), e responde 200, 409 e 400
  nos outros casos.
- `painel-da-central.js` — o painel ao lado da fila na Central: o botão
  da pessoa abre o painel sem sair da tela, a mensagem vem do modelo da
  regra com o nome dela, a lista "Outros modelos" traz o repositório
  todo (inclusive os modelos criados pela equipe), "Enviar no WhatsApp" pergunta se saiu e só o
  "Sim, enviada" registra o contato e o próximo check-in, feito e adiado
  passam para a próxima pessoa, a nota entra no histórico, e o que tem
  tela própria (folha, pendência) continua sendo link.
- `painel-do-checkin.js` — o painel do check-in enxuto: etiquetas só
  com turma e tempo de casa, "Alertas" com no máximo três itens
  curtos, em texto de produto (sem repetir o motivo da fila), a
  frequência numa linha com as últimas aulas, sem o quadro de resumo,
  e as respostas do check-in fechadas até pedir, gravadas como a
  avaliação de 1 a 5 com o que falta e o próximo passo.
- `metas.js` — a tela Campanha de matrícula (ex-Metas): a base da meta faz a conta combinada
  (renovações = alunas do ciclo anterior × %, matrículas novas = meta
  de alunas − renovações, leads = matrículas ÷ conversão) e grava as
  metas para as outras telas; recusa campanha com fim antes do início
  e conversão zero; as semanas começam no início da campanha e cada
  lead cai na semana dele; a tabela mostra até 4 semanas, com setas,
  filtro e período maior; cada número abre a lista de quem está nele;
  a lista de matrículas traz pacote, mensalidade e início das aulas, e
  o calendário do ciclo (que veio de Matrículas do ciclo) grava as
  datas que a agenda usa.

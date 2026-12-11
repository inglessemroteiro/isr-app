# Notas para quem trabalha neste repositório

## Banco central (apps-script-sistema.js)

Sempre que `apps-script-sistema.js` mudar (e `VERSAO_SCRIPT` subir), lembre a
Gabi, em português, de publicar a versão nova NA IMPLANTAÇÃO CERTA:

1. Colar o arquivo inteiro no Apps Script e salvar.
2. Implantar → Gerenciar implantações → escolher a implantação cujo ID começa
   com `AKfycbxZeK` (termina em `267M0`) — é a que o site usa → lápis →
   Versão: Nova versão → Implantar.
3. Não criar "Nova implantação" (gera outro endereço; o site continua no antigo).

Depois, confira a versão no ar: o endereço `…/exec` sem `?action=` devolve
`versao`. Em 11/12/2026 a versão foi publicada na implantação errada e os
vídeos do YouTube deixaram de ser guardados sem que nada avisasse.

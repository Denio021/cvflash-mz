# CVFLASH

Site responsivo de criação de currículos, com formulário manual, bot guiado e revisão de texto por IA através da Google Gemini API.

## Configurar na Vercel
1. Envia o conteúdo desta pasta para a raiz do repositório GitHub e importa o projeto na Vercel.
2. Em **Settings → Environment Variables**, adiciona `GEMINI_API_KEY` com a tua chave privada criada no Google AI Studio.
3. Opcionalmente, define `GEMINI_MODEL`. O padrão é `gemini-3.5-flash-lite`, modelo Flash-Lite indicado para tarefas leves e de maior volume.
4. Faz Deploy ou Redeploy.

A chave deve ficar apenas nas variáveis de ambiente da Vercel. Nunca a coloques no HTML, `script.js` ou num repositório público.

## Funcionalidades
- Português e inglês.
- Três modelos seleccionáveis: Clássico, Executivo e Corporativo.
- Bot guiado por perguntas e formulário manual; ambos continuam disponíveis.
- A IA é chamada para corrigir ortografia/gramática e organizar o conteúdo, não para conversar a cada passo.
- Botão **Organizar com IA** também no formulário manual.
- A IA é instruída a não inventar factos; nome, email, telefone e localização são preservados diretamente do formulário.
- Pré-visualização imediata com marca de água grande e visível.
- Preço apresentado: **40 MT por currículo**.
- Modal demonstrativo com M-Pesa e e-Mola.
- Gerador de PDF A4; exportação limpa continua bloqueada até existir confirmação de pagamento validada no servidor.

## Limitações antes do lançamento
- O bot usa perguntas predefinidas; não é um chatbot de conversa livre com IA. Isto reduz chamadas e consumo.
- A revisão Gemini só funciona depois de configurar `GEMINI_API_KEY` na Vercel.
- Pagamentos M-Pesa/e-Mola ainda são demonstrativos; não existe integração nem confirmação real. Não solicites pagamentos nesta versão.
- A autorização de download deve ser implementada no servidor após validar uma transação real.
- Definir política de privacidade, retenção e eliminação dos dados antes de publicar. Os campos enviados para revisão passam pelo servidor e são encaminhados à Google Gemini API.

## Estrutura
- `index.html` — interface e formulários.
- `style.css` — estilos e marca de água.
- `script.js` — bot guiado, formulário, pré-visualização e fluxo de revisão.
- `api/chat.js` — endpoint serverless Gemini, sem expor a chave.
- `vercel.json` — configuração da Vercel.

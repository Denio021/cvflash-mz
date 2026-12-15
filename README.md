# CVFLASH

Aplicação responsiva para criação de currículos em português e inglês, com assistente Gemini guiado, formulário manual, pré-visualização e exportação PDF.

## Configuração na Vercel
1. Envia o conteúdo desta pasta para a raiz do repositório GitHub e importa o projecto na Vercel.
2. Em **Settings → Environment Variables**, adiciona `GEMINI_API_KEY` com a chave privada criada no Google AI Studio.
3. Opcionalmente, define `GEMINI_MODEL`. O padrão é `gemini-3.5-flash-lite`.
4. Faz Deploy ou Redeploy.

A chave Gemini deve ficar apenas nas variáveis de ambiente da Vercel. Nunca a coloques no HTML, em `script.js` ou num repositório público.

## Funcionalidades actuais
- Página de apresentação (`index.html`) separada da área de criação (`criar/index.html`).
- Assistente Gemini com conversa guiada e natural, uma pergunta de cada vez.
- Recolha obrigatória de nome, área pretendida, formação, experiência, competências, idiomas e certificados (ou confirmação explícita de que não possui).
- Correcção ortográfica e gramatical durante a recolha e na revisão final, sem alterar factos ou dados de identidade.
- Estado completo do currículo enviado em cada turno para reduzir repetições e perda de contexto.
- Formulário manual alternativo.
- Campos para nome, área pretendida, contactos, localização, resumo, experiência, formação, competências, idiomas e certificados.
- Português e inglês na área de criação.
- Três modelos: Clássico, Executivo e Corporativo.
- Fotografia opcional, redimensionada no navegador; não é enviada à Gemini.
- O assistente utiliza a Gemini API quando o cliente escolhe a conversa inteligente; a informação sobre tratamento de dados permanece na política de privacidade, sem caixa de consentimento a bloquear a conversa.
- Política de privacidade inicial em `/privacidade/`.
- Pré-visualização e indicador de progresso.
- Revisão de texto por IA sem autorização para inventar factos.
- Pré-visualização com marca de água e exportação PDF preparada, ainda sujeita a testes visuais reais em navegador.
- Preço apresentado: 40 MT por currículo.

## Privacidade e dados
Quando o cliente usa o assistente ou solicita a revisão, o texto necessário é enviado pelo servidor à Google Gemini API. A fotografia permanece no navegador no fluxo actual. O protótipo não exige conta e não inclui uma base de dados própria para guardar currículos. A política de privacidade deve ser revista e completada com os dados do responsável, canais de contacto e prazos de conservação antes do lançamento comercial.

## Pagamentos — etapa posterior
M-Pesa e e-Mola continuam em modo demonstrativo. Não existe integração nem confirmação real de transacções. O PDF final continua bloqueado por segurança. A implementação de pagamentos será feita apenas na última etapa, conforme o plano do projecto.

## Estrutura
- `index.html` — página de apresentação.
- `criar/index.html` — área de criação do currículo.
- `privacidade/index.html` — informação inicial de privacidade.
- `style.css` — estilos, responsividade e modelos.
- `script.js` — conversa, formulário, pré-visualização, fotografia e PDF.
- `api/chat.js` — endpoint serverless da Gemini API.
- `vercel.json` — configuração da Vercel.

## Área administrativa (Google)
A rota `/admin/` utiliza Supabase Auth com Google OAuth. O servidor valida cada token contra o Supabase Auth e só autoriza o e-mail proprietário definido em `lib/admin-auth.js`. Não basta esconder a página: os endpoints administrativos também verificam a sessão.

### Configuração necessária antes de publicar
1. Cria um projecto no Supabase.
2. Em **Authentication → Providers → Google**, activa Google e configura o OAuth Client ID e Client Secret obtidos no Google Cloud Console.
3. Em **Authentication → URL Configuration**, define o Site URL como `https://cvflash-mz.vercel.app` e adiciona `https://cvflash-mz.vercel.app/admin/` aos Redirect URLs permitidos. Durante desenvolvimento, adiciona também o endereço local/de preview que utilizares.
4. Na Vercel, cria estas variáveis de ambiente para Production (e Preview, se necessário):
   - `SUPABASE_URL` — Project URL do Supabase.
   - `SUPABASE_ANON_KEY` — chave publicável/anon do Supabase (é usada no browser; não é uma chave de serviço).
   - `SUPABASE_SERVICE_ROLE_KEY` — chave secreta de serviço, apenas no servidor. Nunca a coloques no HTML ou no GitHub.
   - Mantém também `GEMINI_API_KEY` no servidor.
5. Executa `supabase/cvflash_ai_events.sql` no SQL Editor do Supabase. A tabela guarda apenas contagens/eventos técnicos, modelo, estado, duração e data; não guarda nomes, contactos nem conteúdo dos currículos.
6. Faz Redeploy na Vercel e testa `/admin/` com a conta Google proprietária autorizada.

O Google OAuth também exige que o domínio de callback do Supabase esteja autorizado nas credenciais OAuth do Google Cloud. O domínio de callback aparece no painel Supabase em Authentication → Providers → Google.

### Funcionalidades administrativas incluídas
- Login Google e autorização exclusiva do proprietário.
- Estado de configuração da Gemini, Supabase e métricas.
- Métricas e actividade recente da IA, quando a tabela SQL está instalada.
- Laboratório PDF com dados de demonstração para os modelos Clássico, Executivo e Corporativo. A rota do laboratório valida a sessão administrativa no servidor antes de habilitar o teste no navegador.

**Importante:** a geração do PDF continua a acontecer no navegador, tal como no fluxo actual. O laboratório é uma ferramenta de teste do proprietário, não substitui a futura validação de pagamento no servidor. M-Pesa/e-Mola continuam demonstrativos e a integração de pagamentos permanece deliberadamente fora desta fase.

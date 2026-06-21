# Deploy no EasyPanel — Finanças (app + Postgres + agente Telegram)

Tudo roda no EasyPanel: 1 serviço **Postgres** + 1 serviço **App** (Next.js). O webhook do
Telegram aponta para o domínio do app. Não precisa de Vercel nem Supabase.

## 1. Criar o banco (Postgres)
1. No projeto do EasyPanel → **+ Service → Postgres**.
2. Nome do serviço: `financas_db`. Defina uma senha.
3. Anote duas connection strings:
   - **interna** (para o app, dentro do EasyPanel): `postgres://postgres:SENHA@financas_db:5432/postgres`
   - **externa** (host/porta públicos do EasyPanel, para você rodar o `db:push` do seu PC).
4. **Criar as tabelas com Prisma (sem SQL na mão):** no seu computador, coloque a
   connection string **externa** em `DATABASE_URL` no `.env.local` e rode:
   ```
   npm install
   npm run db:push
   ```
   O Prisma cria todas as tabelas a partir de [prisma/schema.prisma](prisma/schema.prisma).
   - Se o Postgres externo exigir SSL, acrescente `?sslmode=require` no fim da `DATABASE_URL`.

## 2. Criar o app (a partir do GitHub)
1. **+ Service → App** → conecte o repositório GitHub privado deste projeto.
2. Build: **Dockerfile** (o repo já tem um). Porta interna: **3000**.
3. Em **Domains**, adicione um domínio (HTTPS automático). Guarde a URL, ex.:
   `https://financas.seudominio.com`.
4. Em **Environment**, defina as variáveis (veja [.env.example](.env.example)):
   - `DATABASE_URL` = a string interna do passo 1
   - `AUTH_SECRET` = um valor longo e aleatório (ex.: `openssl rand -base64 48`)
   - `ANTHROPIC_API_KEY` = chave da Anthropic (console.anthropic.com)
   - `TELEGRAM_BOT_TOKEN` = token do @BotFather
   - `TELEGRAM_WEBHOOK_SECRET` = um segredo qualquer que você inventa
   - `APP_URL` = a URL pública do app
   - `DATABASE_SSL` = deixe vazio (Postgres interno não usa SSL)
5. **Deploy**.

## 3. Criar o bot no Telegram
1. No Telegram, fale com **@BotFather** → `/newbot` → siga os passos → copie o **token**.
2. Coloque o token em `TELEGRAM_BOT_TOKEN` (passo 2.4) e refaça o deploy se necessário.

## 4. Registrar o webhook
No seu computador, com o `.env.local` preenchido (mesmos valores), rode:
```
npm run setwebhook
```
Isso aponta o Telegram para `APP_URL/api/telegram`. Para remover: `node scripts/set-webhook.mjs --delete`.

## 5. Usar
1. Abra o app no domínio → **Cadastrar** (cria sua conta e sua "família").
2. Crie ao menos uma **conta** (ex.: Nubank).
3. No início do app, toque em **Conectar Telegram** → copie o código.
4. No seu bot, envie `/conectar SEU_CODIGO`.
5. Agora fale com o bot: *"gastei 50 no mercado hoje"*, *"quanto gastei esse mês?"*. O dashboard reflete na hora.

## Teste rápido do agente sem Telegram (opcional)
Logado no app, dá para chamar `POST /api/assistant` com `{ "message": "..." }` (usa o cookie de sessão do navegador) — útil para validar o agente.

## Segurança
- `.env.local` e segredos **nunca** vão pro Git (já no `.gitignore`).
- `SUPABASE_*` não existe mais; o acesso ao banco é só pelo servidor (driver `pg`).
- O bot só responde a quem estiver **vinculado** via `/conectar`.

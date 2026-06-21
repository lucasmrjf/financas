// Registra (ou remove) o webhook do Telegram apontando para o app.
// Uso:
//   node scripts/set-webhook.mjs           -> registra usando APP_URL
//   node scripts/set-webhook.mjs --delete  -> remove o webhook
//
// Lê variáveis de .env.local (ou do ambiente): TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, APP_URL
import { readFileSync } from "node:fs";

function loadEnv() {
  try {
    const raw = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
    for (const line of raw.split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch {
    /* sem .env.local: usa só o ambiente */
  }
}
loadEnv();

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const appUrl = (process.env.APP_URL || "").replace(/\/$/, "");
const remove = process.argv.includes("--delete");

if (!token) {
  console.error("Falta TELEGRAM_BOT_TOKEN.");
  process.exit(1);
}

const api = (method) => `https://api.telegram.org/bot${token}/${method}`;

async function main() {
  if (remove) {
    const r = await fetch(api("deleteWebhook"), { method: "POST" });
    console.log("deleteWebhook:", await r.text());
    return;
  }
  if (!appUrl) {
    console.error("Falta APP_URL (ex.: https://financas.seudominio.com).");
    process.exit(1);
  }
  const body = {
    url: `${appUrl}/api/telegram`,
    secret_token: secret || undefined,
    allowed_updates: ["message"],
  };
  const r = await fetch(api("setWebhook"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  console.log("setWebhook:", await r.text());
  const info = await fetch(api("getWebhookInfo"));
  console.log("getWebhookInfo:", await info.text());
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

// Wrapper que carrega o .env.local e roda o Prisma com os argumentos passados.
// (O Prisma só lê .env por padrão; o app usa .env.local.)
// Ex.: node scripts/prisma.mjs db push
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

try {
  const raw = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
  for (const line of raw.split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch {
  /* sem .env.local: usa só o ambiente */
}

if (!process.env.DATABASE_URL) {
  console.error("Falta DATABASE_URL. Preencha no .env.local (a connection string do seu Postgres).");
  process.exit(1);
}

const args = process.argv.slice(2);
const r = spawnSync("npx", ["prisma", ...args], { stdio: "inherit", shell: true, env: process.env });
process.exit(r.status ?? 1);

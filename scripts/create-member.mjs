/**
 * Cria um login de membro da família direto no banco (alternativa à UI do painel).
 * Uso (com DATABASE_URL no ambiente):
 *   node scripts/create-member.mjs <email-do-dono> <email-novo> <senha>
 * Ex.: node scripts/create-member.mjs lucas@ex.com mae@ex.com senha123
 */
import pg from "pg";
import bcrypt from "bcryptjs";

const [ownerEmail, newEmail, password] = process.argv.slice(2);
if (!ownerEmail || !newEmail || !password || password.length < 6) {
  console.error("Uso: node scripts/create-member.mjs <email-do-dono> <email-novo> <senha(min 6)>");
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("Falta DATABASE_URL no ambiente.");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
try {
  const owner = await pool.query("select id from users where email = $1", [ownerEmail.toLowerCase().trim()]);
  if (!owner.rows[0]) throw new Error(`Dono não encontrado: ${ownerEmail}`);
  const fam = await pool.query("select family_id from family_members where user_id = $1 limit 1", [owner.rows[0].id]);
  if (!fam.rows[0]) throw new Error("O dono ainda não tem família (faça login no app uma vez).");

  const exists = await pool.query("select 1 from users where email = $1", [newEmail.toLowerCase().trim()]);
  if (exists.rows[0]) throw new Error(`Email já cadastrado: ${newEmail}`);

  const hash = await bcrypt.hash(password, 10);
  const user = await pool.query(
    "insert into users (email, password_hash) values ($1, $2) returning id",
    [newEmail.toLowerCase().trim(), hash],
  );
  await pool.query(
    "insert into family_members (family_id, user_id, role) values ($1, $2, 'member')",
    [fam.rows[0].family_id, user.rows[0].id],
  );
  console.log(`✅ Acesso criado: ${newEmail} (membro da família de ${ownerEmail}).`);
} catch (e) {
  console.error("Erro:", e.message ?? e);
  process.exitCode = 1;
} finally {
  await pool.end();
}

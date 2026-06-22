import "server-only";
import { query, one, getPool } from "./db";
import { installmentDates } from "./finance";

/* ======================= Tipos ======================= */
export type DBUser = { id: string; email: string; password_hash: string };
export type Account = {
  id: string;
  name: string;
  type: string;
  initial_balance: number;
  closing_day: number | null;
  due_day: number | null;
  credit_limit: number | null;
};
export type Category = { id: string; name: string; kind: string };
export type Transaction = {
  id: string;
  date: string;
  kind: string;
  amount: number;
  description: string | null;
  account_id: string;
  category_id: string | null;
  installment_number: number | null;
  installment_total: number | null;
};

/* ======================= Usuários / Família ======================= */
export async function createUser(email: string, passwordHash: string): Promise<{ id: string }> {
  const row = await one<{ id: string }>(
    "insert into users (email, password_hash) values ($1, $2) returning id",
    [email.toLowerCase().trim(), passwordHash],
  );
  return row!;
}

export function getUserByEmail(email: string) {
  return one<DBUser>("select id, email, password_hash from users where email = $1", [
    email.toLowerCase().trim(),
  ]);
}

export function getUserById(id: string) {
  return one<{ id: string; email: string }>("select id, email from users where id = $1", [id]);
}

/** Garante (e retorna) a família do usuário, criando se necessário. */
export async function ensureFamily(userId: string): Promise<string> {
  const existing = await one<{ family_id: string }>(
    "select family_id from family_members where user_id = $1 limit 1",
    [userId],
  );
  if (existing) return existing.family_id;

  const fam = await one<{ id: string }>(
    "insert into families (name) values ('Minha família') returning id",
    [],
  );
  await query(
    "insert into family_members (family_id, user_id, role) values ($1, $2, 'owner')",
    [fam!.id, userId],
  );
  return fam!.id;
}

export async function getFamilyId(userId: string): Promise<string | null> {
  const row = await one<{ family_id: string }>(
    "select family_id from family_members where user_id = $1 limit 1",
    [userId],
  );
  return row?.family_id ?? null;
}

/* ======================= Contas ======================= */
export function listAccounts(familyId: string) {
  return query<Account>(
    `select id, name, type, initial_balance::float8 as initial_balance,
            closing_day, due_day, credit_limit::float8 as credit_limit
     from accounts where family_id = $1 order by name`,
    [familyId],
  );
}

export function createAccount(
  familyId: string,
  a: { name: string; type: string; initial_balance: number; closing_day?: number | null; due_day?: number | null; credit_limit?: number | null },
) {
  return one<Account>(
    `insert into accounts (family_id, name, type, initial_balance, closing_day, due_day, credit_limit)
     values ($1,$2,$3,$4,$5,$6,$7) returning *`,
    [familyId, a.name, a.type, a.initial_balance, a.closing_day ?? null, a.due_day ?? null, a.credit_limit ?? null],
  );
}

export function updateAccount(
  familyId: string,
  id: string,
  a: { name: string; type: string; initial_balance: number; closing_day?: number | null; due_day?: number | null; credit_limit?: number | null },
) {
  return one<Account>(
    `update accounts set name=$3, type=$4, initial_balance=$5, closing_day=$6, due_day=$7, credit_limit=$8
     where id=$1 and family_id=$2 returning *`,
    [id, familyId, a.name, a.type, a.initial_balance, a.closing_day ?? null, a.due_day ?? null, a.credit_limit ?? null],
  );
}

export function deleteAccount(familyId: string, id: string) {
  return query("delete from accounts where id=$1 and family_id=$2", [id, familyId]);
}

export async function findAccountByName(familyId: string, name: string): Promise<Account | null> {
  const accs = await listAccounts(familyId);
  const n = norm(name);
  return accs.find((a) => norm(a.name) === n) ?? accs.find((a) => norm(a.name).includes(n)) ?? null;
}

/* ======================= Categorias ======================= */
export function listCategories(familyId: string) {
  return query<Category>(
    "select id, name, kind from categories where family_id = $1 order by name",
    [familyId],
  );
}

export function createCategory(familyId: string, c: { name: string; kind: string }) {
  return one<Category>(
    "insert into categories (family_id, name, kind) values ($1,$2,$3) returning id, name, kind",
    [familyId, c.name, c.kind],
  );
}

export function deleteCategory(familyId: string, id: string) {
  return query("delete from categories where id=$1 and family_id=$2", [id, familyId]);
}

export async function findCategoryByName(familyId: string, name: string, kind?: string): Promise<Category | null> {
  const cats = (await listCategories(familyId)).filter((c) => !kind || c.kind === kind);
  const n = norm(name);
  return cats.find((c) => norm(c.name) === n) ?? cats.find((c) => norm(c.name).includes(n)) ?? null;
}

/* ======================= Transações ======================= */
export function listTransactions(familyId: string, range?: { start?: string; end?: string }) {
  const params: unknown[] = [familyId];
  let where = "family_id = $1";
  if (range?.start) { params.push(range.start); where += ` and date >= $${params.length}`; }
  if (range?.end) { params.push(range.end); where += ` and date < $${params.length}`; }
  return query<Transaction>(
    `select id, to_char(date,'YYYY-MM-DD') as date, kind, amount::float8 as amount, description,
            account_id, category_id, installment_number, installment_total
     from transactions where ${where} order by date desc, created_at desc`,
    params,
  );
}

export async function createTransaction(
  familyId: string,
  t: { kind: string; amount: number; date: string; account_id: string; category_id: string | null; description: string | null; installments?: number },
) {
  const n = Math.max(1, t.installments || 1);
  if (n === 1) {
    await query(
      `insert into transactions (family_id, account_id, category_id, kind, amount, date, description)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [familyId, t.account_id, t.category_id, t.kind, t.amount, t.date, t.description],
    );
    return { count: 1 };
  }
  // `amount` é o valor TOTAL da compra; dividimos igualmente entre as n parcelas.
  // Trabalhamos em centavos e distribuímos a sobra nas primeiras parcelas para a
  // soma das parcelas bater exatamente com o total (ex.: 100 em 3x = 33,34 + 33,33 + 33,33).
  const totalCents = Math.round(t.amount * 100);
  const baseCents = Math.floor(totalCents / n);
  const extraCents = totalCents - baseCents * n;
  const group = crypto.randomUUID();
  const dates = installmentDates(t.date, n);
  const client = await getPool().connect();
  try {
    await client.query("begin");
    for (let i = 0; i < dates.length; i++) {
      const amount = (baseCents + (i < extraCents ? 1 : 0)) / 100;
      await client.query(
        `insert into transactions (family_id, account_id, category_id, kind, amount, date, description, installment_group, installment_number, installment_total)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [familyId, t.account_id, t.category_id, t.kind, amount, dates[i], t.description, group, i + 1, n],
      );
    }
    await client.query("commit");
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }
  return { count: n };
}

export function updateTransaction(
  familyId: string,
  id: string,
  t: { account_id?: string; category_id?: string | null; kind?: string; amount?: number; date?: string; description?: string | null },
) {
  return one<Transaction>(
    `update transactions set
       account_id = coalesce($3, account_id),
       category_id = $4,
       kind = coalesce($5, kind),
       amount = coalesce($6, amount),
       date = coalesce($7, date),
       description = $8
     where id=$1 and family_id=$2 returning id`,
    [id, familyId, t.account_id ?? null, t.category_id ?? null, t.kind ?? null, t.amount ?? null, t.date ?? null, t.description ?? null],
  );
}

export function deleteTransaction(familyId: string, id: string) {
  return query("delete from transactions where id=$1 and family_id=$2", [id, familyId]);
}

/* ======================= Telegram / Agente ======================= */
/** Registra o update_id; retorna true se é novo, false se já foi processado. */
export async function recordUpdate(updateId: number): Promise<boolean> {
  try {
    const res = await getPool().query(
      "insert into telegram_updates (update_id) values ($1) on conflict do nothing returning update_id",
      [updateId],
    );
    return (res.rowCount ?? 0) > 0;
  } catch {
    return false;
  }
}

export async function getFamilyByTelegram(telegramUserId: number): Promise<string | null> {
  const row = await one<{ family_id: string }>(
    "select family_id from telegram_links where telegram_user_id = $1",
    [telegramUserId],
  );
  return row?.family_id ?? null;
}

export async function linkTelegram(telegramUserId: number, code: string): Promise<boolean> {
  const row = await one<{ family_id: string }>(
    "select family_id from telegram_link_codes where code = $1 and expires_at > now()",
    [code.trim()],
  );
  if (!row) return false;
  await query(
    `insert into telegram_links (telegram_user_id, family_id) values ($1,$2)
     on conflict (telegram_user_id) do update set family_id = excluded.family_id`,
    [telegramUserId, row.family_id],
  );
  await query("delete from telegram_link_codes where code = $1", [code.trim()]);
  return true;
}

export async function createLinkCode(familyId: string): Promise<string> {
  const code = String(Math.floor(100000 + Math.random() * 900000)); // 6 dígitos
  await query(
    "insert into telegram_link_codes (code, family_id) values ($1,$2) on conflict (code) do update set family_id = excluded.family_id, expires_at = now() + interval '15 minutes'",
    [code, familyId],
  );
  return code;
}

export async function loadAgentHistory(familyId: string, limit = 20) {
  const rows = await query<{ role: string; content: string }>(
    "select role, content from agent_messages where family_id = $1 order by created_at desc limit $2",
    [familyId, limit],
  );
  return rows.reverse();
}

export async function saveAgentMessages(familyId: string, msgs: { role: string; content: string }[]) {
  for (const m of msgs) {
    await query("insert into agent_messages (family_id, role, content) values ($1,$2,$3)", [
      familyId,
      m.role,
      m.content,
    ]);
  }
}

/* ======================= util ======================= */
function norm(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

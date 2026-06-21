import "server-only";
import { Pool } from "pg";

/**
 * Pool de conexões PostgreSQL (driver pg). Server-only.
 * Lê DATABASE_URL. Para SSL (Postgres externo), defina DATABASE_SSL=true.
 */
let pool: Pool | null = null;

export function getPool(): Pool {
  if (pool) return pool;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Falta DATABASE_URL.");
  pool = new Pool({
    connectionString,
    ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
    max: 5,
  });
  return pool;
}

/** Executa uma query e retorna as linhas. */
export async function query<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const res = await getPool().query(text, params);
  return res.rows as T[];
}

/** Executa uma query e retorna a primeira linha (ou null). */
export async function one<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

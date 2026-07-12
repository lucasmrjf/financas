/**
 * Matemática financeira compartilhada entre o dashboard, as transações e o agente.
 * Mantém um único lugar de verdade para saldos, somatórios e parcelas.
 */
import { ymdLocal, parseLocalDate } from "./date";

export type FinAccount = { id: string; name: string; initial_balance: number };
export type FinTx = {
  amount: number;
  kind: string;
  date: string;
  account_id: string;
  category_id?: string | null;
};

/**
 * Datas das parcelas (mensais) a partir de uma data inicial "YYYY-MM-DD".
 * O dia é limitado ao último dia de cada mês: compra em 31/jan gera parcela
 * em 28/fev (e não "3/mar" por estouro do Date).
 */
export function installmentDates(dateStr: string, n: number): string[] {
  const [y, m, d] = dateStr.split("-").map(Number);
  const count = Math.max(1, n || 1);
  return Array.from({ length: count }, (_, i) => {
    const lastDay = new Date(y, m + i, 0).getDate();
    return ymdLocal(new Date(y, m - 1 + i, Math.min(d, lastDay)));
  });
}

/** Saldo de uma conta = saldo inicial + entradas − saídas. */
export function accountBalance(account: FinAccount, txs: FinTx[]): number {
  const net = txs
    .filter((t) => t.account_id === account.id)
    .reduce((s, t) => s + (t.kind === "income" ? Number(t.amount) : -Number(t.amount)), 0);
  return Number(account.initial_balance) + net;
}

/** Soma dos saldos de todas as contas. */
export function totalBalance(accounts: FinAccount[], txs: FinTx[]): number {
  return accounts.reduce((s, a) => s + accountBalance(a, txs), 0);
}

/** Soma das transações de um tipo ('income' | 'expense'). */
export function sumByKind(txs: FinTx[], kind: "income" | "expense"): number {
  return txs.filter((t) => t.kind === kind).reduce((s, t) => s + Number(t.amount), 0);
}

/** A transação está dentro de [start, endExclusive)? */
export function inRange(t: FinTx, start: Date, endExclusive: Date): boolean {
  const d = parseLocalDate(t.date);
  return d >= start && d < endExclusive;
}

import { getAuthFamily } from "@/lib/auth";
import { listTransactions, createTransaction } from "@/lib/repo";
import { checkBudgetAlert } from "@/lib/budgets";

export const runtime = "nodejs";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(req: Request) {
  const auth = await getAuthFamily();
  if (!auth) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const url = new URL(req.url);
  const start = url.searchParams.get("start") || undefined;
  const end = url.searchParams.get("end") || undefined;
  return Response.json({ transactions: await listTransactions(auth.familyId, { start, end }) });
}

export async function POST(req: Request) {
  const auth = await getAuthFamily();
  if (!auth) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const amount = Number(b.amount);
  if (!amount || amount <= 0 || !b.account_id || !b.date) {
    return Response.json({ error: "Valor, conta e data são obrigatórios." }, { status: 400 });
  }
  if (!DATE_RE.test(String(b.date))) {
    return Response.json({ error: "Data inválida: use o formato YYYY-MM-DD." }, { status: 400 });
  }
  const kind = b.kind === "income" ? "income" : "expense";
  const categoryId = b.category_id || null;
  const result = await createTransaction(auth.familyId, {
    kind,
    amount,
    date: String(b.date),
    account_id: String(b.account_id),
    category_id: categoryId,
    description: b.description?.trim() || null,
    installments: Math.max(1, Number(b.installments) || 1),
  });
  // Alerta de limite por categoria (Telegram) — não bloqueia nem falha o lançamento.
  if (kind === "expense" && categoryId) {
    await checkBudgetAlert(auth.familyId, categoryId, result.created);
  }
  return Response.json({ ok: true, count: result.count });
}

import { getAuthFamily } from "@/lib/auth";
import { listTransactions, createTransaction } from "@/lib/repo";

export const runtime = "nodejs";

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
  const result = await createTransaction(auth.familyId, {
    kind: b.kind === "income" ? "income" : "expense",
    amount,
    date: String(b.date),
    account_id: String(b.account_id),
    category_id: b.category_id || null,
    description: b.description?.trim() || null,
    installments: Math.max(1, Number(b.installments) || 1),
  });
  return Response.json({ ok: true, ...result });
}

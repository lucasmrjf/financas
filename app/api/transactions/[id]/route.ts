import { getAuthFamily } from "@/lib/auth";
import { updateTransaction, deleteTransaction } from "@/lib/repo";

export const runtime = "nodejs";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuthFamily();
  if (!auth) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;
  const b = await req.json().catch(() => ({}));
  await updateTransaction(auth.familyId, id, {
    account_id: b.account_id || undefined,
    category_id: b.category_id ?? null,
    kind: b.kind,
    amount: b.amount !== undefined ? Number(b.amount) : undefined,
    date: b.date,
    description: b.description?.trim() || null,
  });
  return Response.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuthFamily();
  if (!auth) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;
  await deleteTransaction(auth.familyId, id);
  return Response.json({ ok: true });
}

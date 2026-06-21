import { getAuthFamily } from "@/lib/auth";
import { updateAccount, deleteAccount } from "@/lib/repo";

export const runtime = "nodejs";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuthFamily();
  if (!auth) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;
  const b = await req.json().catch(() => ({}));
  if (!b.name?.trim()) return Response.json({ error: "Nome é obrigatório." }, { status: 400 });
  const isCard = b.type === "credit_card";
  const account = await updateAccount(auth.familyId, id, {
    name: String(b.name).trim(),
    type: b.type || "checking",
    initial_balance: Number(b.initial_balance) || 0,
    closing_day: isCard ? Number(b.closing_day) || null : null,
    due_day: isCard ? Number(b.due_day) || null : null,
    credit_limit: isCard ? Number(b.credit_limit) || null : null,
  });
  return Response.json({ account });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuthFamily();
  if (!auth) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;
  await deleteAccount(auth.familyId, id);
  return Response.json({ ok: true });
}

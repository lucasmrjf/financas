import { getAuthFamily } from "@/lib/auth";
import { listAccounts, createAccount } from "@/lib/repo";

export const runtime = "nodejs";

export async function GET() {
  const auth = await getAuthFamily();
  if (!auth) return Response.json({ error: "unauthenticated" }, { status: 401 });
  return Response.json({ accounts: await listAccounts(auth.familyId) });
}

export async function POST(req: Request) {
  const auth = await getAuthFamily();
  if (!auth) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  if (!b.name?.trim()) return Response.json({ error: "Nome é obrigatório." }, { status: 400 });
  const isCard = b.type === "credit_card";
  const account = await createAccount(auth.familyId, {
    name: String(b.name).trim(),
    type: b.type || "checking",
    initial_balance: Number(b.initial_balance) || 0,
    closing_day: isCard ? Number(b.closing_day) || null : null,
    due_day: isCard ? Number(b.due_day) || null : null,
    credit_limit: isCard ? Number(b.credit_limit) || null : null,
  });
  return Response.json({ account });
}

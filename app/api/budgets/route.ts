import { getAuthFamily } from "@/lib/auth";
import { listBudgets, upsertBudget, deleteBudget } from "@/lib/repo";
import { getBudgetStatuses } from "@/lib/budgets";

export const runtime = "nodejs";

/** Lista limites com a situação do mês atual (gasto, %, status). */
export async function GET() {
  const auth = await getAuthFamily();
  if (!auth) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const [budgets, statuses] = await Promise.all([
    listBudgets(auth.familyId),
    getBudgetStatuses(auth.familyId),
  ]);
  return Response.json({ budgets, statuses });
}

/** Define (ou remove, com monthly_limit <= 0) o limite mensal de uma categoria. */
export async function PUT(req: Request) {
  const auth = await getAuthFamily();
  if (!auth) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const categoryId = String(b.category_id ?? "");
  const limit = Number(b.monthly_limit);
  if (!categoryId) return Response.json({ error: "category_id é obrigatório." }, { status: 400 });

  if (!Number.isFinite(limit) || limit <= 0) {
    await deleteBudget(auth.familyId, categoryId);
    return Response.json({ ok: true, removed: true });
  }
  await upsertBudget(auth.familyId, categoryId, Math.round(limit * 100) / 100);
  return Response.json({ ok: true });
}

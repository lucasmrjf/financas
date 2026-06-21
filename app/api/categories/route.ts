import { getAuthFamily } from "@/lib/auth";
import { listCategories, createCategory } from "@/lib/repo";

export const runtime = "nodejs";

export async function GET() {
  const auth = await getAuthFamily();
  if (!auth) return Response.json({ error: "unauthenticated" }, { status: 401 });
  return Response.json({ categories: await listCategories(auth.familyId) });
}

export async function POST(req: Request) {
  const auth = await getAuthFamily();
  if (!auth) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  if (!b.name?.trim()) return Response.json({ error: "Nome é obrigatório." }, { status: 400 });
  const category = await createCategory(auth.familyId, {
    name: String(b.name).trim(),
    kind: b.kind === "income" ? "income" : "expense",
  });
  return Response.json({ category });
}

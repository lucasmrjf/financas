import { getAuthFamily } from "@/lib/auth";
import { deleteCategory } from "@/lib/repo";

export const runtime = "nodejs";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuthFamily();
  if (!auth) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;
  await deleteCategory(auth.familyId, id);
  return Response.json({ ok: true });
}

import { getUserId, clearSessionCookie } from "@/lib/auth";
import { getUserById, ensureFamily } from "@/lib/repo";

export const runtime = "nodejs";

export async function GET() {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const user = await getUserById(userId);
  if (!user) {
    await clearSessionCookie();
    return Response.json({ error: "unauthenticated" }, { status: 401 });
  }
  const familyId = await ensureFamily(userId);
  return Response.json({ user, familyId });
}

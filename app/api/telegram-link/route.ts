import { getAuthFamily } from "@/lib/auth";
import { createLinkCode } from "@/lib/repo";

export const runtime = "nodejs";

export async function POST() {
  const auth = await getAuthFamily();
  if (!auth) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const code = await createLinkCode(auth.familyId);
  return Response.json({ code });
}

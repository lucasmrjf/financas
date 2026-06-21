import { getUserByEmail, ensureFamily } from "@/lib/repo";
import { verifyPassword, setSessionCookie } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const { email, password } = await req.json().catch(() => ({}));
  if (!email || !password) {
    return Response.json({ error: "Informe email e senha." }, { status: 400 });
  }
  const user = await getUserByEmail(email);
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return Response.json({ error: "Email ou senha inválidos." }, { status: 401 });
  }
  await ensureFamily(user.id);
  await setSessionCookie(user.id);
  return Response.json({ ok: true });
}

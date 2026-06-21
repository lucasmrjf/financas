import { createUser, getUserByEmail, ensureFamily } from "@/lib/repo";
import { hashPassword, setSessionCookie } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const { email, password } = await req.json().catch(() => ({}));
  if (!email || !password || String(password).length < 6) {
    return Response.json({ error: "Email e senha (mín. 6) são obrigatórios." }, { status: 400 });
  }
  const exists = await getUserByEmail(email);
  if (exists) return Response.json({ error: "Este email já está cadastrado." }, { status: 400 });

  const hash = await hashPassword(password);
  const user = await createUser(email, hash);
  await ensureFamily(user.id);
  await setSessionCookie(user.id);
  return Response.json({ ok: true });
}

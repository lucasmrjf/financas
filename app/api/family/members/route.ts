import { getAuthFamily, hashPassword } from "@/lib/auth";
import { listFamilyMembers, getMemberRole, getUserByEmail, createFamilyMemberUser } from "@/lib/repo";

export const runtime = "nodejs";

export async function GET() {
  const auth = await getAuthFamily();
  if (!auth) return Response.json({ error: "unauthenticated" }, { status: 401 });
  return Response.json({ members: await listFamilyMembers(auth.familyId) });
}

/** Cria um login para outro membro da família (mesmas contas e transações). Só o dono pode. */
export async function POST(req: Request) {
  const auth = await getAuthFamily();
  if (!auth) return Response.json({ error: "unauthenticated" }, { status: 401 });

  const role = await getMemberRole(auth.familyId, auth.userId);
  if (role !== "owner") {
    return Response.json({ error: "Só o dono da família pode criar novos acessos." }, { status: 403 });
  }

  const { email, password } = await req.json().catch(() => ({}));
  if (!email || !String(email).includes("@") || !password || String(password).length < 6) {
    return Response.json({ error: "Email válido e senha (mín. 6 caracteres) são obrigatórios." }, { status: 400 });
  }
  const exists = await getUserByEmail(String(email));
  if (exists) return Response.json({ error: "Este email já está cadastrado." }, { status: 400 });

  const hash = await hashPassword(String(password));
  await createFamilyMemberUser(auth.familyId, String(email), hash);
  return Response.json({ ok: true });
}

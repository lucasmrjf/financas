import { getAuthFamily } from "@/lib/auth";
import { listAccounts, listCategories, listTransactions } from "@/lib/repo";

export const runtime = "nodejs";

export async function GET() {
  const auth = await getAuthFamily();
  if (!auth) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const [accounts, categories, transactions] = await Promise.all([
    listAccounts(auth.familyId),
    listCategories(auth.familyId),
    listTransactions(auth.familyId),
  ]);
  return Response.json({ accounts, categories, transactions });
}

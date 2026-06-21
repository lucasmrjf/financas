import { getAuthFamily } from "@/lib/auth";
import { runAgent, type ChatMessage } from "@/lib/agent/runAgent";
import { loadAgentHistory, saveAgentMessages } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Conversa com o agente pelo próprio app (logado). Serve para testar o agente
 * sem Telegram e como base para um chat dentro do app no futuro.
 */
export async function POST(req: Request) {
  const auth = await getAuthFamily();
  if (!auth) return Response.json({ error: "unauthenticated" }, { status: 401 });

  const { message } = await req.json().catch(() => ({}));
  if (!message?.trim()) return Response.json({ error: "Mensagem vazia." }, { status: 400 });

  const history = (await loadAgentHistory(auth.familyId)) as ChatMessage[];
  const reply = await runAgent({ familyId: auth.familyId, history, userMessage: String(message) });

  await saveAgentMessages(auth.familyId, [
    { role: "user", content: String(message) },
    { role: "assistant", content: reply },
  ]);

  return Response.json({ reply });
}

import { sendMessage } from "@/lib/telegram";
import { runAgent } from "@/lib/agent/runAgent";
import {
  recordUpdate, getFamilyByTelegram, linkTelegram, loadAgentHistory, saveAgentMessages,
} from "@/lib/repo";
import type { ChatMessage } from "@/lib/agent/runAgent";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ok = () => Response.json({ ok: true });

const WELCOME = `Olá! Sou seu assistente financeiro. 💰

Para começar, conecte este chat à sua conta:
1. Abra o app de finanças no navegador (logado).
2. No início, toque em "Conectar Telegram" e copie o código.
3. Aqui no chat, envie: /conectar SEU_CODIGO

Depois é só falar comigo, ex.: "gastei 50 no mercado hoje".`;

export async function POST(req: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret && req.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    return new Response("forbidden", { status: 401 });
  }

  let update: {
    update_id?: number;
    message?: { chat?: { id?: number }; from?: { id?: number }; text?: string };
  };
  try {
    update = await req.json();
  } catch {
    return ok();
  }

  const msg = update.message;
  const chatId = msg?.chat?.id;
  const fromId = msg?.from?.id;
  const text = (msg?.text ?? "").trim();
  if (!chatId || !fromId || !text) return ok();

  // Dedupe: evita reprocessar retries do Telegram (lançamentos duplicados).
  if (typeof update.update_id === "number") {
    const isNew = await recordUpdate(update.update_id);
    if (!isNew) return ok();
  }

  try {
    if (text.startsWith("/start")) {
      await sendMessage(chatId, WELCOME);
      return ok();
    }

    if (text.startsWith("/conectar")) {
      const code = text.replace("/conectar", "").trim();
      if (!code) {
        await sendMessage(chatId, "Envie o código assim: /conectar SEU_CODIGO");
        return ok();
      }
      const linked = await linkTelegram(fromId, code);
      await sendMessage(
        chatId,
        linked
          ? '✅ Conectado! Agora é só falar comigo, ex.: "gastei 50 no mercado hoje".'
          : "Código inválido ou expirado. Gere um novo no app.",
      );
      return ok();
    }

    const familyId = await getFamilyByTelegram(fromId);
    if (!familyId) {
      await sendMessage(chatId, "Este chat ainda não está conectado. Envie /start para ver como conectar.");
      return ok();
    }

    const history = (await loadAgentHistory(familyId)) as ChatMessage[];
    const reply = await runAgent({ familyId, history, userMessage: text });

    await saveAgentMessages(familyId, [
      { role: "user", content: text },
      { role: "assistant", content: reply },
    ]);
    await sendMessage(chatId, reply);
    return ok();
  } catch (e) {
    console.error("Erro no webhook do Telegram:", e);
    await sendMessage(chatId, "Tive um problema ao processar. Tente de novo em instantes.");
    return ok();
  }
}

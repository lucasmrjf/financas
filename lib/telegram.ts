import "server-only";

const API = "https://api.telegram.org";

function token(): string {
  const t = process.env.TELEGRAM_BOT_TOKEN;
  if (!t) throw new Error("Falta TELEGRAM_BOT_TOKEN.");
  return t;
}

/** Envia uma mensagem de texto para um chat do Telegram. */
export async function sendMessage(chatId: number | string, text: string): Promise<void> {
  // O Telegram limita mensagens a 4096 caracteres.
  const body = text.length > 4096 ? text.slice(0, 4093) + "..." : text;
  try {
    const res = await fetch(`${API}/bot${token()}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: body }),
    });
    if (!res.ok) {
      console.error("Telegram sendMessage falhou:", res.status, await res.text());
    }
  } catch (e) {
    console.error("Telegram sendMessage erro:", e);
  }
}

import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { toolDefinitions, runTool, type ToolContext } from "./tools";
import { todayInSaoPaulo } from "../date";
import { listAccounts, listCategories } from "../repo";

const ANTHROPIC_MODEL = "claude-sonnet-4-6";
// Groq é compatível com a API da OpenAI. Modelo padrão com bom suporte a ferramentas.
const GROQ_MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MAX_ITERATIONS = 8;

export type ChatMessage = { role: "user" | "assistant"; content: string };

/**
 * Roda o agente: recebe o histórico + a mensagem nova, deixa o modelo usar as
 * ferramentas (loop tool_use) e devolve o texto final para responder no Telegram.
 * Autonomia: executa o que está claro; confirma apenas quando há ambiguidade real.
 *
 * Provedor escolhido por env LLM_PROVIDER ("groq" | "anthropic"). Se não definido,
 * usa Groq quando há GROQ_API_KEY, senão Anthropic. Assim dá para alternar grátis
 * (Groq) <-> Claude sem mexer no código.
 */
export async function runAgent(opts: {
  familyId: string;
  history: ChatMessage[];
  userMessage: string;
}): Promise<string> {
  const { familyId, history, userMessage } = opts;
  const ctx: ToolContext = { familyId };

  // Contexto de contas/categorias para o agente resolver nomes com precisão.
  const [accs, cats] = await Promise.all([listAccounts(familyId), listCategories(familyId)]);
  // Nomes entre aspas e separados por "; " para o modelo não confundir um nome
  // que contenha "e", "&", "/" ou vírgula (ex.: "Lucas & Sara") com vários nomes.
  const accList = accs.length
    ? accs.map((a) => `"${a.name}"`).join("; ")
    : "(nenhuma cadastrada)";
  const catList = cats.length
    ? cats.map((c) => `"${c.name}" (${c.kind === "income" ? "entrada" : "saída"})`).join("; ")
    : "(nenhuma cadastrada)";

  const system = `Você é o assistente financeiro pessoal do usuário, operando por Telegram, em português do Brasil.
Hoje é ${todayInSaoPaulo()} (fuso America/Sao_Paulo).

Seu papel é registrar e consultar finanças usando as ferramentas disponíveis.
Regras:
- Datas sempre em YYYY-MM-DD. Converta "hoje", "ontem", "anteontem" a partir da data de hoje.
- Valores em reais (BRL): "50", "R$ 50" e "50 reais" significam 50.00.
- Autonomia: quando o pedido estiver claro (ex.: "gastei 50 no mercado"), execute direto. Só pergunte quando faltar um dado essencial ou houver ambiguidade real (ex.: existem várias contas e o usuário não disse qual).
- Os nomes de contas e categorias abaixo estão entre aspas e são literais: cada item é UM nome único, mesmo que contenha "e", "&", "/" ou vírgulas. Nunca divida um nome em vários nem invente contas que não estão na lista.
- Se existe só UMA conta cadastrada, use-a sem perguntar.
- Em compras parceladas, o campo amount é o valor TOTAL da compra (não o da parcela). Ex.: "TV de 1800 em 10x" => amount=1800, installments=10. O sistema divide entre as parcelas.
- Se uma categoria citada não existir, crie-a com create_category e prossiga.
- Nunca invente saldos ou valores: consulte com as ferramentas (get_summary, list_transactions, list_accounts).
- Limites de gasto: se o resultado de create_transaction trouxer "budget" com status "perto do limite" ou "estourado", avise na mesma resposta (ex.: "⚠️ Mercado já está em 85% do limite do mês"). Para "estou no limite?"/"quanto posso gastar?", use get_budget_status.
- Respostas curtas e diretas, confirmando o que foi feito. Ex.: "✅ Lancei R$ 50,00 em Mercado (conta Nubank), hoje."

Contas atuais: ${accList}.
Categorias atuais: ${catList}.`;

  const provider = (process.env.LLM_PROVIDER || (process.env.GROQ_API_KEY ? "groq" : "anthropic")).toLowerCase();

  if (provider === "groq") {
    if (!process.env.GROQ_API_KEY) {
      return "⚠️ Configuração pendente: falta a chave do Groq (GROQ_API_KEY).";
    }
    return runGroq({ system, history, userMessage, ctx });
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return "⚠️ Configuração pendente: falta a chave da API do Claude (ANTHROPIC_API_KEY).";
  }
  return runAnthropic({ system, history, userMessage, ctx });
}

// --- Anthropic (Claude) -----------------------------------------------------

async function runAnthropic(opts: {
  system: string;
  history: ChatMessage[];
  userMessage: string;
  ctx: ToolContext;
}): Promise<string> {
  const { system, history, userMessage, ctx } = opts;
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const messages: Anthropic.MessageParam[] = [
    ...history.map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: userMessage },
  ];

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const response = await client.messages.create({
      model: ANTHROPIC_MODEL,
      max_tokens: 2048,
      system,
      tools: toolDefinitions as unknown as Anthropic.Tool[],
      messages,
    });

    if (response.stop_reason === "tool_use") {
      messages.push({ role: "assistant", content: response.content });
      const toolResults: Anthropic.ToolResultBlockParam[] = [];
      for (const block of response.content) {
        if (block.type === "tool_use") {
          let result: unknown;
          try {
            result = await runTool(block.name, block.input, ctx);
          } catch (e) {
            result = { ok: false, error: String(e) };
          }
          toolResults.push({ type: "tool_result", tool_use_id: block.id, content: JSON.stringify(result) });
        }
      }
      messages.push({ role: "user", content: toolResults });
      continue;
    }

    const text = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
    return text || "Pronto.";
  }

  return "Não consegui concluir agora. Pode tentar reformular o pedido?";
}

// --- Groq (API compatível com OpenAI) ---------------------------------------

type OAIToolCall = { id: string; function: { name: string; arguments: string } };
type OAIMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: OAIToolCall[];
  tool_call_id?: string;
};

/** Converte as ferramentas (formato Anthropic) para o formato function-calling da OpenAI/Groq. */
function openAITools() {
  return toolDefinitions.map((t) => ({
    type: "function" as const,
    function: { name: t.name, description: t.description, parameters: t.input_schema },
  }));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * POST no Groq com 1 retry automático em caso de 429 (limite de tokens/min do
 * plano grátis). Respeita o header Retry-After quando presente (limitado a 8s
 * para não estourar o tempo do webhook do Telegram).
 */
async function groqChat(body: unknown): Promise<Response> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      },
      body: JSON.stringify(body),
    });
    if (res.status !== 429 || attempt === 1) return res;
    const retryAfter = Number(res.headers.get("retry-after")) || 4;
    await sleep(Math.min(retryAfter, 8) * 1000);
  }
  // Inalcançável (o loop sempre retorna), mas o TS exige um retorno.
  return fetch(GROQ_URL, { method: "POST" });
}

async function runGroq(opts: {
  system: string;
  history: ChatMessage[];
  userMessage: string;
  ctx: ToolContext;
}): Promise<string> {
  const { system, history, userMessage, ctx } = opts;
  const tools = openAITools();

  const messages: OAIMessage[] = [
    { role: "system", content: system },
    ...history.map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: userMessage },
  ];

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const res = await groqChat({
      model: GROQ_MODEL,
      messages,
      tools,
      tool_choice: "auto",
      temperature: 0.2,
      max_tokens: 1024,
    });

    if (res.status === 429) {
      return "⏳ Muitas mensagens em sequência (limite do plano grátis). Espera uns 30 segundos e manda de novo.";
    }
    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).slice(0, 200);
      return `⚠️ Erro no provedor (Groq ${res.status}). ${detail}`;
    }

    const data = (await res.json()) as {
      choices?: { message?: OAIMessage }[];
    };
    const msg = data.choices?.[0]?.message;
    if (!msg) return "Não consegui processar agora. Pode reformular?";

    if (msg.tool_calls?.length) {
      messages.push({ role: "assistant", content: msg.content ?? "", tool_calls: msg.tool_calls });
      for (const call of msg.tool_calls) {
        let args: unknown = {};
        try {
          args = JSON.parse(call.function.arguments || "{}");
        } catch {
          args = {};
        }
        let result: unknown;
        try {
          result = await runTool(call.function.name, args, ctx);
        } catch (e) {
          result = { ok: false, error: String(e) };
        }
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
      }
      continue;
    }

    return (msg.content || "Pronto.").trim();
  }

  return "Não consegui concluir agora. Pode tentar reformular o pedido?";
}

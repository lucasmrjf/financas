import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { toolDefinitions, runTool, type ToolContext } from "./tools";
import { todayInSaoPaulo } from "../date";
import { listAccounts, listCategories } from "../repo";

const MODEL = "claude-sonnet-4-6";
const MAX_ITERATIONS = 8;

export type ChatMessage = { role: "user" | "assistant"; content: string };

/**
 * Roda o agente: recebe o histórico + a mensagem nova, deixa o Claude usar as
 * ferramentas (loop tool_use) e devolve o texto final para responder no Telegram.
 * Autonomia: executa o que está claro; confirma apenas quando há ambiguidade real.
 */
export async function runAgent(opts: {
  familyId: string;
  history: ChatMessage[];
  userMessage: string;
}): Promise<string> {
  const { familyId, history, userMessage } = opts;

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return "⚠️ Configuração pendente: falta a chave da API do Claude (ANTHROPIC_API_KEY).";
  }

  const client = new Anthropic({ apiKey });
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
- Se uma categoria citada não existir, crie-a com create_category e prossiga.
- Nunca invente saldos ou valores: consulte com as ferramentas (get_summary, list_transactions, list_accounts).
- Respostas curtas e diretas, confirmando o que foi feito. Ex.: "✅ Lancei R$ 50,00 em Mercado (conta Nubank), hoje."

Contas atuais: ${accList}.
Categorias atuais: ${catList}.`;

  const messages: Anthropic.MessageParam[] = [
    ...history.map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: userMessage },
  ];

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const response = await client.messages.create({
      model: MODEL,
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

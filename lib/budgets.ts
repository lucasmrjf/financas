import "server-only";
import { todayInSaoPaulo } from "./date";
import { listBudgets, sumCategoryExpenses, listTelegramChats, listCategories } from "./repo";
import { sendMessage } from "./telegram";
import { brl } from "./format";

/** Limiar de aviso (80%) e de estouro (100%) do limite mensal. */
export const WARN_RATIO = 0.8;

export type BudgetStatus = {
  category_id: string;
  category: string;
  limit: number;
  spent: number;
  pct: number; // 0–100+
  status: "ok" | "warning" | "over";
};

function currentMonthRange(): { start: string; end: string } {
  const [y, m] = todayInSaoPaulo().split("-").map(Number);
  const pad = (v: number) => String(v).padStart(2, "0");
  return { start: `${y}-${pad(m)}-01`, end: m === 12 ? `${y + 1}-01-01` : `${y}-${pad(m + 1)}-01` };
}

/** Situação de todos os limites no mês atual (dashboard, agente e alertas). */
export async function getBudgetStatuses(familyId: string): Promise<BudgetStatus[]> {
  const budgets = await listBudgets(familyId);
  if (budgets.length === 0) return [];
  const { start, end } = currentMonthRange();
  return Promise.all(
    budgets.map(async (b) => {
      const spent = await sumCategoryExpenses(familyId, b.category_id, start, end);
      const pct = b.monthly_limit > 0 ? (spent / b.monthly_limit) * 100 : 0;
      return {
        category_id: b.category_id,
        category: b.category_name,
        limit: b.monthly_limit,
        spent,
        pct: Math.round(pct),
        status: spent >= b.monthly_limit ? "over" : spent >= b.monthly_limit * WARN_RATIO ? "warning" : "ok",
      } as BudgetStatus;
    }),
  );
}

/**
 * Dispara alerta no Telegram se um lançamento fez a categoria CRUZAR 80% ou
 * 100% do limite do mês atual (só no cruzamento, para não repetir a cada gasto).
 * `created` são as parcelas recém-criadas; considera apenas as do mês corrente.
 * Nunca lança erro — alerta é efeito colateral, não pode quebrar o lançamento.
 */
export async function checkBudgetAlert(
  familyId: string,
  categoryId: string | null,
  created: { date: string; amount: number }[],
): Promise<void> {
  try {
    if (!categoryId) return;
    const budgets = await listBudgets(familyId);
    const budget = budgets.find((b) => b.category_id === categoryId);
    if (!budget || budget.monthly_limit <= 0) return;

    const { start, end } = currentMonthRange();
    const addedNow = created
      .filter((c) => c.date >= start && c.date < end)
      .reduce((s, c) => s + c.amount, 0);
    if (addedNow <= 0) return;

    const spentAfter = await sumCategoryExpenses(familyId, categoryId, start, end);
    const spentBefore = spentAfter - addedNow;
    const limit = budget.monthly_limit;

    let text: string | null = null;
    if (spentBefore < limit && spentAfter >= limit) {
      const over = spentAfter - limit;
      text =
        `🚨 Limite estourado em "${budget.category_name}"!\n` +
        `Gasto no mês: ${brl(spentAfter)} de ${brl(limit)}` +
        (over > 0.004 ? ` (${brl(over)} acima).` : ".");
    } else if (spentBefore < limit * WARN_RATIO && spentAfter >= limit * WARN_RATIO) {
      const pct = Math.round((spentAfter / limit) * 100);
      text =
        `⚠️ Atenção: "${budget.category_name}" chegou a ${pct}% do limite.\n` +
        `Gasto no mês: ${brl(spentAfter)} de ${brl(limit)} — restam ${brl(limit - spentAfter)}.`;
    }
    if (!text) return;

    const chats = await listTelegramChats(familyId);
    await Promise.all(chats.map((chatId) => sendMessage(chatId, text!)));
  } catch (e) {
    console.error("checkBudgetAlert falhou:", e);
  }
}

/** Resumo textual dos limites (usado pela tool do agente). */
export async function budgetSummaryForAgent(familyId: string) {
  const statuses = await getBudgetStatuses(familyId);
  if (statuses.length === 0) {
    const cats = await listCategories(familyId);
    return {
      budgets: [],
      note:
        cats.length > 0
          ? "Nenhum limite de gasto definido. O usuário pode definir limites na tela de Categorias do app."
          : "Nenhuma categoria nem limite cadastrado.",
    };
  }
  return {
    budgets: statuses.map((s) => ({
      category: s.category,
      monthly_limit: s.limit,
      spent_this_month: s.spent,
      percent_used: s.pct,
      remaining: Math.round((s.limit - s.spent) * 100) / 100,
      status: s.status === "over" ? "estourado" : s.status === "warning" ? "perto do limite (≥80%)" : "ok",
    })),
  };
}

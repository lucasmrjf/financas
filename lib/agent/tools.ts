import "server-only";
import { todayInSaoPaulo, parseLocalDate } from "../date";
import { accountBalance, totalBalance, sumByKind, type FinAccount, type FinTx } from "../finance";
import {
  listAccounts, createAccount, listCategories, createCategory,
  findAccountByName, findCategoryByName, listTransactions, createTransaction,
  updateTransaction, deleteTransaction,
} from "../repo";
import { checkBudgetAlert, budgetSummaryForAgent, getBudgetStatuses } from "../budgets";

export type ToolContext = { familyId: string };

const ACCOUNT_TYPES = ["checking", "wallet", "savings", "credit_card"] as const;

/** Definições das ferramentas no formato da Anthropic Messages API. */
export const toolDefinitions = [
  {
    name: "list_accounts",
    description: "Lista as contas da família com o saldo atual de cada uma e o saldo total.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "create_account",
    description: "Cria uma nova conta (conta corrente, carteira, poupança ou cartão de crédito).",
    input_schema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Nome da conta, ex.: 'Nubank'." },
        type: { type: "string", enum: ACCOUNT_TYPES, description: "Tipo. Padrão: checking." },
        initial_balance: { type: "number", description: "Saldo inicial. Padrão 0." },
      },
      required: ["name"],
    },
  },
  {
    name: "list_categories",
    description: "Lista categorias da família. Opcionalmente filtra por tipo.",
    input_schema: {
      type: "object",
      properties: { kind: { type: "string", enum: ["expense", "income"] } },
    },
  },
  {
    name: "create_category",
    description: "Cria uma categoria de saída (expense) ou entrada (income).",
    input_schema: {
      type: "object",
      properties: { name: { type: "string" }, kind: { type: "string", enum: ["expense", "income"] } },
      required: ["name", "kind"],
    },
  },
  {
    name: "create_transaction",
    description:
      "Lança uma transação (entrada ou saída). Resolve a conta e a categoria pelo nome. " +
      "Se houver várias contas e nenhuma for informada, retorna a lista para você perguntar.",
    input_schema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["expense", "income"] },
        amount: {
          type: "number",
          description:
            "Valor TOTAL da compra (positivo). Em compras parceladas é o valor total, NÃO o da parcela — o sistema divide automaticamente. Ex.: 'TV de 1800 em 10x' → amount=1800, installments=10.",
        },
        date: { type: "string", description: "Data YYYY-MM-DD. Padrão: hoje." },
        account: { type: "string", description: "Nome da conta." },
        category: { type: "string", description: "Nome da categoria (opcional)." },
        description: { type: "string" },
        installments: { type: "number", description: "Nº de parcelas mensais. Padrão 1 (à vista)." },
      },
      required: ["kind", "amount"],
    },
  },
  {
    name: "list_transactions",
    description: "Lista transações por período/filtros, mais recentes primeiro.",
    input_schema: {
      type: "object",
      properties: {
        start: { type: "string", description: "YYYY-MM-DD (inclusive)." },
        end: { type: "string", description: "YYYY-MM-DD (exclusivo)." },
        kind: { type: "string", enum: ["expense", "income"] },
        account: { type: "string" },
        category: { type: "string" },
        limit: { type: "number", description: "Padrão 50." },
      },
    },
  },
  {
    name: "update_transaction",
    description: "Edita uma transação existente pelo id (obtido em list_transactions).",
    input_schema: {
      type: "object",
      properties: {
        id: { type: "string" },
        amount: { type: "number" },
        date: { type: "string" },
        description: { type: "string" },
        category: { type: "string" },
      },
      required: ["id"],
    },
  },
  {
    name: "delete_transaction",
    description: "Exclui uma transação pelo id.",
    input_schema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
  },
  {
    name: "get_budget_status",
    description:
      "Situação dos limites de gasto por categoria no mês atual: limite, gasto, % usado e status " +
      "(ok / perto do limite / estourado). Use quando o usuário perguntar se está no limite, quanto ainda pode gastar etc.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "get_summary",
    description:
      "Resumo de um período: entradas, saídas, gastos por categoria e saldo total atual. Sem datas, usa o mês atual.",
    input_schema: {
      type: "object",
      properties: { start: { type: "string" }, end: { type: "string" } },
    },
  },
];

type ToolInput = Record<string, unknown>;

function monthRangeBR(): { start: string; end: string } {
  const [y, m] = todayInSaoPaulo().split("-").map(Number);
  const pad = (v: number) => String(v).padStart(2, "0");
  return { start: `${y}-${pad(m)}-01`, end: m === 12 ? `${y + 1}-01-01` : `${y}-${pad(m + 1)}-01` };
}

export async function runTool(name: string, rawInput: unknown, ctx: ToolContext): Promise<unknown> {
  const input = (rawInput ?? {}) as ToolInput;
  const fid = ctx.familyId;

  switch (name) {
    case "list_accounts": {
      const accounts = await listAccounts(fid);
      const txs = (await listTransactions(fid)) as unknown as FinTx[];
      return {
        accounts: accounts.map((a) => ({ name: a.name, type: a.type, balance: accountBalance(a as FinAccount, txs) })),
        total_balance: totalBalance(accounts as FinAccount[], txs),
      };
    }

    case "create_account": {
      const accName = String(input.name ?? "").trim();
      if (!accName) return { ok: false, error: "Nome da conta é obrigatório." };
      const type = ACCOUNT_TYPES.includes(input.type as never) ? (input.type as string) : "checking";
      await createAccount(fid, { name: accName, type, initial_balance: Number(input.initial_balance) || 0 });
      return { ok: true, created: { name: accName, type } };
    }

    case "list_categories": {
      const cats = await listCategories(fid);
      const filtered = input.kind ? cats.filter((c) => c.kind === input.kind) : cats;
      return { categories: filtered.map((c) => ({ name: c.name, kind: c.kind })) };
    }

    case "create_category": {
      const catName = String(input.name ?? "").trim();
      if (!catName) return { ok: false, error: "Nome da categoria é obrigatório." };
      const kind = input.kind === "income" ? "income" : "expense";
      await createCategory(fid, { name: catName, kind });
      return { ok: true, created: { name: catName, kind } };
    }

    case "create_transaction": {
      const kind = input.kind === "income" ? "income" : "expense";
      const amount = Number(input.amount);
      if (!amount || amount <= 0) return { ok: false, error: "Informe um valor positivo." };

      const accounts = await listAccounts(fid);
      if (accounts.length === 0) {
        return { ok: false, error: "Nenhuma conta cadastrada. Crie uma conta antes (create_account)." };
      }
      let account = input.account ? await findAccountByName(fid, String(input.account)) : null;
      if (!account && !input.account && accounts.length === 1) account = accounts[0];
      if (!account) {
        return {
          ok: false, need_account: true,
          available_accounts: accounts.map((a) => a.name),
          error: "Conta não identificada. Pergunte ao usuário qual usar.",
        };
      }

      let categoryId: string | null = null;
      if (input.category) {
        const cat = await findCategoryByName(fid, String(input.category), kind);
        if (!cat) {
          const cats = (await listCategories(fid)).filter((c) => c.kind === kind);
          return {
            ok: false, need_category: true,
            available_categories: cats.map((c) => c.name),
            error: `Categoria '${input.category}' não existe para ${kind}. Crie com create_category ou confirme outra.`,
          };
        }
        categoryId = cat.id;
      }

      const date = (input.date as string) || todayInSaoPaulo();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return { ok: false, error: `Data inválida: "${date}". Use YYYY-MM-DD.` };
      }
      const installments = Math.max(1, Number(input.installments) || 1);
      const r = await createTransaction(fid, {
        kind, amount, date, account_id: account.id, category_id: categoryId,
        description: (input.description as string) || null, installments,
      });

      // Alerta de limite (Telegram, todos os chats da família) + status para o agente comentar.
      let budget: unknown;
      if (kind === "expense" && categoryId) {
        await checkBudgetAlert(fid, categoryId, r.created);
        const status = (await getBudgetStatuses(fid)).find((s) => s.category_id === categoryId);
        if (status) {
          budget = {
            monthly_limit: status.limit,
            spent_this_month: status.spent,
            percent_used: status.pct,
            status: status.status === "over" ? "estourado" : status.status === "warning" ? "perto do limite" : "ok",
          };
        }
      }

      return {
        ok: true,
        created: {
          kind, date, account: account.name, installments: r.count,
          total_amount: amount,
          per_installment: r.count > 1 ? Math.round((amount / r.count) * 100) / 100 : amount,
        },
        budget,
      };
    }

    case "list_transactions": {
      const accounts = await listAccounts(fid);
      const cats = await listCategories(fid);
      const accFilter = input.account ? await findAccountByName(fid, String(input.account)) : null;
      const catFilter = input.category ? await findCategoryByName(fid, String(input.category)) : null;
      const limit = Math.min(200, Math.max(1, Number(input.limit) || 50));

      let txs = await listTransactions(fid, {
        start: input.start as string | undefined,
        end: input.end as string | undefined,
      });
      if (input.kind) txs = txs.filter((t) => t.kind === input.kind);
      if (accFilter) txs = txs.filter((t) => t.account_id === accFilter.id);
      if (catFilter) txs = txs.filter((t) => t.category_id === catFilter.id);

      const accName = (id: string) => accounts.find((a) => a.id === id)?.name ?? "—";
      const catName = (id: string | null) => cats.find((c) => c.id === id)?.name ?? null;
      return {
        transactions: txs.slice(0, limit).map((t) => ({
          id: t.id, date: t.date, kind: t.kind, amount: Number(t.amount),
          description: t.description, account: accName(t.account_id), category: catName(t.category_id),
        })),
      };
    }

    case "update_transaction": {
      const id = String(input.id ?? "");
      if (!id) return { ok: false, error: "id é obrigatório." };
      let categoryId: string | null | undefined;
      if (input.category !== undefined) {
        const cat = await findCategoryByName(fid, String(input.category));
        categoryId = cat?.id ?? null;
      }
      await updateTransaction(fid, id, {
        amount: input.amount !== undefined ? Number(input.amount) : undefined,
        date: input.date as string | undefined,
        description: input.description !== undefined ? String(input.description) : undefined,
        category_id: categoryId,
      });
      return { ok: true };
    }

    case "delete_transaction": {
      const id = String(input.id ?? "");
      if (!id) return { ok: false, error: "id é obrigatório." };
      await deleteTransaction(fid, id);
      return { ok: true };
    }

    case "get_budget_status": {
      return budgetSummaryForAgent(fid);
    }

    case "get_summary": {
      const range = monthRangeBR();
      const start = (input.start as string) || range.start;
      const end = (input.end as string) || range.end;
      const startD = parseLocalDate(start);
      const endD = parseLocalDate(end);

      const accounts = await listAccounts(fid);
      const cats = await listCategories(fid);
      const allTxs = (await listTransactions(fid)) as unknown as (FinTx & { category_id: string | null })[];
      const periodTxs = allTxs.filter((t) => {
        const d = parseLocalDate(t.date);
        return d >= startD && d < endD;
      });

      const byCat = cats
        .filter((c) => c.kind === "expense")
        .map((c) => ({ category: c.name, total: sumByKind(periodTxs.filter((t) => t.category_id === c.id), "expense") }))
        .filter((x) => x.total > 0)
        .sort((a, b) => b.total - a.total);

      return {
        period: { start, end },
        income: sumByKind(periodTxs, "income"),
        expense: sumByKind(periodTxs, "expense"),
        by_category: byCat,
        total_balance: totalBalance(accounts as FinAccount[], allTxs),
      };
    }

    default:
      return { ok: false, error: `Ferramenta desconhecida: ${name}` };
  }
}

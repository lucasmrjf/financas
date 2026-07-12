/**
 * Client de dados do navegador: chama a API própria do app (/api/*).
 * Substitui o antigo acesso direto ao Supabase.
 */

async function req<T = unknown>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Erro inesperado.");
  return data as T;
}

export type ApiAccount = {
  id: string;
  name: string;
  type: string;
  initial_balance: number;
  closing_day: number | null;
  due_day: number | null;
  credit_limit: number | null;
};
export type ApiCategory = { id: string; name: string; kind: string };
export type ApiTransaction = {
  id: string;
  date: string;
  kind: string;
  amount: number;
  description: string | null;
  account_id: string;
  category_id: string | null;
  installment_number: number | null;
  installment_total: number | null;
  /** "YYYY-MM-DD HH:MM" no fuso de São Paulo. */
  created_at: string;
};
export type ApiBudget = { category_id: string; category_name: string; monthly_limit: number };
export type ApiBudgetStatus = {
  category_id: string;
  category: string;
  limit: number;
  spent: number;
  pct: number;
  status: "ok" | "warning" | "over";
};
export type ApiFamilyMember = { user_id: string; email: string; role: string; created_at: string };

export const api = {
  auth: {
    me: () => req<{ user: { id: string; email: string }; familyId: string }>("GET", "/api/auth/me"),
    login: (email: string, password: string) => req("POST", "/api/auth/login", { email, password }),
    signup: (email: string, password: string) => req("POST", "/api/auth/signup", { email, password }),
    logout: () => req("POST", "/api/auth/logout"),
  },
  accounts: {
    list: () => req<{ accounts: ApiAccount[] }>("GET", "/api/accounts").then((r) => r.accounts),
    create: (body: Record<string, unknown>) => req("POST", "/api/accounts", body),
    update: (id: string, body: Record<string, unknown>) => req("PATCH", `/api/accounts/${id}`, body),
    remove: (id: string) => req("DELETE", `/api/accounts/${id}`),
  },
  categories: {
    list: () => req<{ categories: ApiCategory[] }>("GET", "/api/categories").then((r) => r.categories),
    create: (body: Record<string, unknown>) => req("POST", "/api/categories", body),
    remove: (id: string) => req("DELETE", `/api/categories/${id}`),
  },
  transactions: {
    list: (range?: { start?: string; end?: string }) => {
      const q = new URLSearchParams();
      if (range?.start) q.set("start", range.start);
      if (range?.end) q.set("end", range.end);
      const qs = q.toString();
      return req<{ transactions: ApiTransaction[] }>("GET", `/api/transactions${qs ? `?${qs}` : ""}`).then(
        (r) => r.transactions,
      );
    },
    create: (body: Record<string, unknown>) => req("POST", "/api/transactions", body),
    update: (id: string, body: Record<string, unknown>) => req("PATCH", `/api/transactions/${id}`, body),
    remove: (id: string) => req("DELETE", `/api/transactions/${id}`),
  },
  dashboard: {
    get: () =>
      req<{ accounts: ApiAccount[]; categories: ApiCategory[]; transactions: ApiTransaction[] }>(
        "GET",
        "/api/dashboard",
      ),
  },
  budgets: {
    list: () => req<{ budgets: ApiBudget[]; statuses: ApiBudgetStatus[] }>("GET", "/api/budgets"),
    set: (categoryId: string, monthlyLimit: number) =>
      req("PUT", "/api/budgets", { category_id: categoryId, monthly_limit: monthlyLimit }),
    remove: (categoryId: string) =>
      req("PUT", "/api/budgets", { category_id: categoryId, monthly_limit: 0 }),
  },
  family: {
    members: () => req<{ members: ApiFamilyMember[] }>("GET", "/api/family/members").then((r) => r.members),
    addMember: (email: string, password: string) =>
      req("POST", "/api/family/members", { email, password }),
  },
  telegramLink: () => req<{ code: string }>("POST", "/api/telegram-link").then((r) => r.code),
};

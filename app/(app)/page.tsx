"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Tx = { amount: number; kind: string; date: string; category_id: string | null; account_id: string };
type Account = { id: string; name: string; initial_balance: number };
type Category = { id: string; name: string; kind: string };

function monthRange(y: number, m: number) {
  const s = new Date(y, m, 1).toISOString().slice(0, 10);
  const e = new Date(y, m + 1, 1).toISOString().slice(0, 10);
  return { s, e };
}

export default function DashboardPage() {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [monthTxs, setMonthTxs] = useState<Tx[]>([]);
  const [allTxs, setAllTxs] = useState<Tx[]>([]);

  useEffect(() => {
    (async () => {
      const { s, e } = monthRange(year, month);
      const [a, c, m, all] = await Promise.all([
        supabase.from("accounts").select("id,name,initial_balance"),
        supabase.from("categories").select("id,name,kind"),
        supabase.from("transactions").select("amount,kind,date,category_id,account_id").gte("date", s).lt("date", e),
        supabase.from("transactions").select("amount,kind,date,category_id,account_id"),
      ]);
      setAccounts(a.data ?? []);
      setCats(c.data ?? []);
      setMonthTxs(m.data ?? []);
      setAllTxs(all.data ?? []);
    })();
  }, [year, month]);

  const income = monthTxs.filter((t) => t.kind === "income").reduce((s, t) => s + Number(t.amount), 0);
  const expense = monthTxs.filter((t) => t.kind === "expense").reduce((s, t) => s + Number(t.amount), 0);
  const totalBalance = accounts.reduce((sum, a) => {
    const accTx = allTxs.filter((t) => t.account_id === a.id);
    const net = accTx.reduce((s, t) => s + (t.kind === "income" ? Number(t.amount) : -Number(t.amount)), 0);
    return sum + Number(a.initial_balance) + net;
  }, 0);

  const byCat = cats
    .filter((c) => c.kind === "expense")
    .map((c) => ({
      name: c.name,
      total: monthTxs.filter((t) => t.category_id === c.id && t.kind === "expense").reduce((s, t) => s + Number(t.amount), 0),
    }))
    .filter((x) => x.total > 0)
    .sort((a, b) => b.total - a.total);
  const maxCat = byCat[0]?.total || 1;

  function shift(d: number) {
    const nd = new Date(year, month + d, 1);
    setYear(nd.getFullYear());
    setMonth(nd.getMonth());
  }
  const label = new Date(year, month, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button onClick={() => shift(-1)} className="px-2 text-zinc-400">‹</button>
        <span className="capitalize font-semibold">{label}</span>
        <button onClick={() => shift(1)} className="px-2 text-zinc-400">›</button>
      </div>

      <div className="p-4 rounded bg-zinc-900">
        <div className="text-xs text-zinc-400">Saldo total</div>
        <div className={`text-2xl font-bold ${totalBalance >= 0 ? "text-white" : "text-red-400"}`}>
          R$ {totalBalance.toFixed(2)}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="p-3 rounded bg-zinc-900">
          <div className="text-xs text-zinc-400">Entradas</div>
          <div className="text-green-400 font-bold">R$ {income.toFixed(2)}</div>
        </div>
        <div className="p-3 rounded bg-zinc-900">
          <div className="text-xs text-zinc-400">Saídas</div>
          <div className="text-red-400 font-bold">R$ {expense.toFixed(2)}</div>
        </div>
      </div>

      <div className="p-4 rounded bg-zinc-900">
        <div className="text-sm font-semibold mb-3">Sobra do mês</div>
        <div className={`text-xl font-bold ${income - expense >= 0 ? "text-green-400" : "text-red-400"}`}>
          R$ {(income - expense).toFixed(2)}
        </div>
      </div>

      <div className="p-4 rounded bg-zinc-900 space-y-3">
        <div className="text-sm font-semibold">Gastos por categoria</div>
        {byCat.length === 0 && <p className="text-xs text-zinc-500">Nenhuma saída categorizada neste mês.</p>}
        {byCat.map((c) => (
          <div key={c.name}>
            <div className="flex justify-between text-xs mb-1">
              <span>{c.name}</span>
              <span className="text-zinc-400">R$ {c.total.toFixed(2)}</span>
            </div>
            <div className="h-2 bg-zinc-800 rounded overflow-hidden">
              <div className="h-full bg-red-400" style={{ width: `${(c.total / maxCat) * 100}%` }} />
            </div>
          </div>
        ))}
      </div>

      <div className="p-4 rounded bg-zinc-900 space-y-2">
        <div className="text-sm font-semibold">Contas</div>
        {accounts.map((a) => {
          const net = allTxs.filter((t) => t.account_id === a.id).reduce((s, t) => s + (t.kind === "income" ? Number(t.amount) : -Number(t.amount)), 0);
          const bal = Number(a.initial_balance) + net;
          return (
            <div key={a.id} className="flex justify-between text-sm">
              <span>{a.name}</span>
              <span className={bal >= 0 ? "" : "text-red-400"}>R$ {bal.toFixed(2)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

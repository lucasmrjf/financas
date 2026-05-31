"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { getFamilyId } from "@/lib/family";

type Tx = {
  id: string;
  date: string;
  kind: string;
  amount: number;
  description: string | null;
  account_id: string;
  category_id: string | null;
  installment_number: number | null;
  installment_total: number | null;
};

type Account = { id: string; name: string; type: string };
type Category = { id: string; name: string; kind: string };

function ymd(d: Date) {
  return d.toISOString().slice(0, 10);
}
function monthRange(year: number, month: number) {
  const start = new Date(year, month, 1);
  const end = new Date(year, month + 1, 1);
  return { start: ymd(start), end: ymd(end) };
}

export default function TransactionsPage() {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());

  const [txs, setTxs] = useState<Tx[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [cats, setCats] = useState<Category[]>([]);

  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(ymd(today));
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [description, setDescription] = useState("");
  const [installments, setInstallments] = useState("1");

  async function load() {
    const { start, end } = monthRange(year, month);
    const [txRes, accRes, catRes] = await Promise.all([
      supabase.from("transactions").select("*").gte("date", start).lt("date", end).order("date", { ascending: false }),
      supabase.from("accounts").select("id,name,type").order("name"),
      supabase.from("categories").select("id,name,kind").order("name"),
    ]);
    setTxs(txRes.data ?? []);
    setAccounts(accRes.data ?? []);
    setCats(catRes.data ?? []);
    if (accRes.data?.[0] && !accountId) setAccountId(accRes.data[0].id);
  }
  useEffect(() => { load(); }, [year, month]);

  async function save() {
    const fid = await getFamilyId();
    if (!fid || !accountId) return;
    const amt = Number(amount);
    if (!amt) return;
    const n = Math.max(1, Number(installments) || 1);

    if (n === 1) {
      await supabase.from("transactions").insert({
        family_id: fid, account_id: accountId, category_id: categoryId || null,
        kind, amount: amt, date, description: description || null,
      });
    } else {
      const group = crypto.randomUUID();
      const base = new Date(date);
      const rows = Array.from({ length: n }, (_, i) => {
        const d = new Date(base);
        d.setMonth(d.getMonth() + i);
        return {
          family_id: fid, account_id: accountId, category_id: categoryId || null,
          kind, amount: amt, date: ymd(d),
          description: description || null,
          installment_group: group, installment_number: i + 1, installment_total: n,
        };
      });
      await supabase.from("transactions").insert(rows);
    }
    setAmount(""); setDescription(""); setInstallments("1");
    setOpen(false);
    load();
  }

  async function remove(id: string) {
    await supabase.from("transactions").delete().eq("id", id);
    load();
  }

  const income = txs.filter((t) => t.kind === "income").reduce((s, t) => s + Number(t.amount), 0);
  const expense = txs.filter((t) => t.kind === "expense").reduce((s, t) => s + Number(t.amount), 0);
  const filteredCats = cats.filter((c) => c.kind === kind);
  const monthLabel = new Date(year, month, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

  function shift(delta: number) {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button onClick={() => shift(-1)} className="px-2 text-zinc-400">‹</button>
        <span className="capitalize font-semibold">{monthLabel}</span>
        <button onClick={() => shift(1)} className="px-2 text-zinc-400">›</button>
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

      <button onClick={() => setOpen(true)} className="w-full p-3 rounded bg-white text-black font-semibold">+ Nova transação</button>

      <ul className="space-y-2">
        {txs.map((t) => (
          <li key={t.id} className="p-3 rounded bg-zinc-900 flex justify-between items-center">
            <div>
              <div className="font-semibold">
                {t.description || cats.find((c) => c.id === t.category_id)?.name || "Sem descrição"}
                {t.installment_number && <span className="text-xs text-zinc-500"> ({t.installment_number}/{t.installment_total})</span>}
              </div>
              <div className="text-xs text-zinc-400">
                {new Date(t.date).toLocaleDateString("pt-BR")} · {accounts.find((a) => a.id === t.account_id)?.name}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className={t.kind === "income" ? "text-green-400" : "text-red-400"}>
                R$ {Number(t.amount).toFixed(2)}
              </span>
              <button onClick={() => remove(t.id)} className="text-xs text-zinc-500">x</button>
            </div>
          </li>
        ))}
        {txs.length === 0 && <p className="text-sm text-zinc-500">Nenhuma transação neste mês.</p>}
      </ul>

      {open && (
        <div className="fixed inset-0 bg-black/70 flex items-end sm:items-center justify-center p-4 z-50">
          <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-4 w-full max-w-sm space-y-3">
            <h3 className="font-bold">Nova transação</h3>

            <div className="flex gap-2">
              <button onClick={() => setKind("expense")} className={`flex-1 p-2 rounded ${kind === "expense" ? "bg-red-500 text-white" : "bg-zinc-900 border border-zinc-700"}`}>Saída</button>
              <button onClick={() => setKind("income")} className={`flex-1 p-2 rounded ${kind === "income" ? "bg-green-500 text-white" : "bg-zinc-900 border border-zinc-700"}`}>Entrada</button>
            </div>

            <input className="w-full p-2 rounded bg-zinc-900 border border-zinc-700" type="number" step="0.01" placeholder="Valor" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <input className="w-full p-2 rounded bg-zinc-900 border border-zinc-700" type="date" value={date} onChange={(e) => setDate(e.target.value)} />

            <select className="w-full p-2 rounded bg-zinc-900 border border-zinc-700" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>

            <select className="w-full p-2 rounded bg-zinc-900 border border-zinc-700" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Sem categoria</option>
              {filteredCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>

            <input className="w-full p-2 rounded bg-zinc-900 border border-zinc-700" placeholder="Descrição (opcional)" value={description} onChange={(e) => setDescription(e.target.value)} />

            <input className="w-full p-2 rounded bg-zinc-900 border border-zinc-700" type="number" min="1" placeholder="Parcelas (1 = à vista)" value={installments} onChange={(e) => setInstallments(e.target.value)} />

            <div className="flex gap-2">
              <button onClick={() => setOpen(false)} className="flex-1 p-2 rounded border border-zinc-700">Cancelar</button>
              <button onClick={save} className="flex-1 p-2 rounded bg-white text-black font-semibold">Salvar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

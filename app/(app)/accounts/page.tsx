"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { getFamilyId } from "@/lib/family";

type Account = {
  id: string;
  name: string;
  type: string;
  initial_balance: number;
  closing_day: number | null;
  due_day: number | null;
  credit_limit: number | null;
};

const TYPES = [
  { v: "checking", label: "Conta corrente" },
  { v: "wallet", label: "Carteira" },
  { v: "savings", label: "Poupança" },
  { v: "credit_card", label: "Cartão de crédito" },
];

export default function AccountsPage() {
  const [items, setItems] = useState<Account[]>([]);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState("checking");
  const [initial, setInitial] = useState("0");
  const [closing, setClosing] = useState("");
  const [due, setDue] = useState("");
  const [limit, setLimit] = useState("");
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    const { data } = await supabase.from("accounts").select("*").order("name");
    setItems(data ?? []);
  }
  useEffect(() => { load(); }, []);

  async function save() {
    setErr(null);
    if (!name.trim()) { setErr("Preencha o nome."); return; }
    const fid = await getFamilyId();
    if (!fid) { setErr("Sem família vinculada. Recarregue a página."); return; }
    const { error } = await supabase.from("accounts").insert({
      family_id: fid,
      name,
      type,
      initial_balance: Number(initial) || 0,
      closing_day: type === "credit_card" ? Number(closing) || null : null,
      due_day: type === "credit_card" ? Number(due) || null : null,
      credit_limit: type === "credit_card" ? Number(limit) || null : null,
    });
    if (error) { setErr(error.message); return; }
    setName(""); setInitial("0"); setClosing(""); setDue(""); setLimit("");
    setOpen(false);
    load();
  }

  async function remove(id: string) {
    if (!confirm("Excluir esta conta e todas as transações dela?")) return;
    await supabase.from("accounts").delete().eq("id", id);
    load();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Contas</h2>
        <button onClick={() => setOpen(true)} className="px-3 py-1 rounded bg-white text-black text-sm font-semibold">+ Nova</button>
      </div>

      <ul className="space-y-2">
        {items.map((a) => (
          <li key={a.id} className="p-3 rounded bg-zinc-900 flex justify-between">
            <div>
              <div className="font-semibold">{a.name}</div>
              <div className="text-xs text-zinc-400">
                {TYPES.find((t) => t.v === a.type)?.label} · saldo inicial R$ {Number(a.initial_balance).toFixed(2)}
              </div>
            </div>
            <button onClick={() => remove(a.id)} className="text-xs text-red-400">excluir</button>
          </li>
        ))}
        {items.length === 0 && <p className="text-sm text-zinc-500">Nenhuma conta ainda.</p>}
      </ul>

      {open && (
        <div className="fixed inset-0 bg-black/70 flex items-end sm:items-center justify-center p-4 z-50">
          <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-4 w-full max-w-sm space-y-3">
            <h3 className="font-bold">Nova conta</h3>
            <input className="w-full p-2 rounded bg-zinc-900 border border-zinc-700" placeholder="Nome" value={name} onChange={(e) => setName(e.target.value)} />
            <select className="w-full p-2 rounded bg-zinc-900 border border-zinc-700" value={type} onChange={(e) => setType(e.target.value)}>
              {TYPES.map((t) => <option key={t.v} value={t.v}>{t.label}</option>)}
            </select>
            <input className="w-full p-2 rounded bg-zinc-900 border border-zinc-700" type="number" step="0.01" placeholder="Saldo inicial" value={initial} onChange={(e) => setInitial(e.target.value)} />
            {type === "credit_card" && (
              <>
                <input className="w-full p-2 rounded bg-zinc-900 border border-zinc-700" type="number" placeholder="Dia de fechamento" value={closing} onChange={(e) => setClosing(e.target.value)} />
                <input className="w-full p-2 rounded bg-zinc-900 border border-zinc-700" type="number" placeholder="Dia de vencimento" value={due} onChange={(e) => setDue(e.target.value)} />
                <input className="w-full p-2 rounded bg-zinc-900 border border-zinc-700" type="number" step="0.01" placeholder="Limite" value={limit} onChange={(e) => setLimit(e.target.value)} />
              </>
            )}
            {err && <p className="text-sm text-red-400">{err}</p>}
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

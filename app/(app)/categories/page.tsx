"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { getFamilyId } from "@/lib/family";

type Category = { id: string; name: string; kind: string };

export default function CategoriesPage() {
  const [items, setItems] = useState<Category[]>([]);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"expense" | "income">("expense");

  async function load() {
    const { data } = await supabase.from("categories").select("*").order("name");
    setItems(data ?? []);
  }
  useEffect(() => { load(); }, []);

  async function add() {
    if (!name.trim()) return;
    const fid = await getFamilyId();
    if (!fid) return;
    await supabase.from("categories").insert({ family_id: fid, name, kind });
    setName("");
    load();
  }

  async function remove(id: string) {
    await supabase.from("categories").delete().eq("id", id);
    load();
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold">Categorias</h2>

      <div className="flex gap-2">
        <input className="flex-1 p-2 rounded bg-zinc-900 border border-zinc-700" placeholder="Nome" value={name} onChange={(e) => setName(e.target.value)} />
        <select className="p-2 rounded bg-zinc-900 border border-zinc-700" value={kind} onChange={(e) => setKind(e.target.value as "expense" | "income")}>
          <option value="expense">Saída</option>
          <option value="income">Entrada</option>
        </select>
        <button onClick={add} className="px-3 rounded bg-white text-black font-semibold">+</button>
      </div>

      <ul className="space-y-2">
        {items.map((c) => (
          <li key={c.id} className="p-3 rounded bg-zinc-900 flex justify-between">
            <span>{c.name} <span className="text-xs text-zinc-500">({c.kind === "income" ? "entrada" : "saída"})</span></span>
            <button onClick={() => remove(c.id)} className="text-xs text-red-400">excluir</button>
          </li>
        ))}
        {items.length === 0 && <p className="text-sm text-zinc-500">Nenhuma categoria ainda.</p>}
      </ul>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { api, type ApiCategory } from "@/lib/api";
import {
  Card, Button, IconButton, Input, SegmentedControl,
  Spinner, EmptyState, ConfirmDialog, cn,
} from "@/components/ui";
import { PlusIcon, TrashIcon, TagIcon } from "@/components/icons";

export default function CategoriesPage() {
  const [items, setItems] = useState<ApiCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [adding, setAdding] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function load() {
    setItems(await api.categories.list());
    setLoading(false);
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  async function add() {
    if (!name.trim()) return;
    setAdding(true);
    try {
      await api.categories.create({ name: name.trim(), kind });
      setName("");
      load();
    } finally {
      setAdding(false);
    }
  }

  async function confirmDelete() {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await api.categories.remove(deleteId);
    } finally {
      setDeleting(false);
      setDeleteId(null);
      load();
    }
  }

  const expenses = items.filter((c) => c.kind === "expense");
  const incomes = items.filter((c) => c.kind === "income");

  function renderGroup(title: string, list: ApiCategory[], tone: "expense" | "income") {
    if (list.length === 0) return null;
    return (
      <div className="space-y-2">
        <h3 className="text-xs font-medium text-muted px-1">{title}</h3>
        <ul className="space-y-2">
          {list.map((c) => (
            <li key={c.id}>
              <Card className="flex items-center gap-3 p-3 pl-4">
                <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", tone === "income" ? "bg-income" : "bg-expense")} />
                <span className="flex-1 truncate">{c.name}</span>
                <IconButton label="Excluir categoria" onClick={() => setDeleteId(c.id)} className="text-faint hover:text-expense">
                  <TrashIcon size={18} />
                </IconButton>
              </Card>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold tracking-tight">Categorias</h2>

      <Card className="p-4 space-y-3">
        <SegmentedControl
          value={kind}
          onChange={setKind}
          options={[{ value: "expense", label: "Saída" }, { value: "income", label: "Entrada" }]}
          className="w-full"
        />
        <div className="flex gap-2">
          <Input
            placeholder="Nome da categoria"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") add(); }}
          />
          <Button onClick={add} loading={adding} aria-label="Adicionar categoria" className="px-4 shrink-0">
            <PlusIcon size={18} />
          </Button>
        </div>
      </Card>

      {loading ? (
        <div className="flex justify-center py-16 text-accent"><Spinner size={28} /></div>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<TagIcon size={32} />}
            title="Nenhuma categoria ainda"
            hint="Crie categorias para classificar entradas e saídas."
          />
        </Card>
      ) : (
        <div className="space-y-5">
          {renderGroup("Saídas", expenses, "expense")}
          {renderGroup("Entradas", incomes, "income")}
        </div>
      )}

      <ConfirmDialog
        open={deleteId !== null}
        title="Excluir categoria?"
        description="As transações ligadas a ela ficarão sem categoria."
        confirmLabel="Excluir"
        danger
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteId(null)}
      />
    </div>
  );
}

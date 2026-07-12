"use client";

import { useEffect, useState } from "react";
import { api, type ApiCategory, type ApiBudget } from "@/lib/api";
import { brl } from "@/lib/format";
import {
  Card, Button, IconButton, Input, SegmentedControl, Sheet, Field,
  Spinner, EmptyState, ConfirmDialog, cn,
} from "@/components/ui";
import { PlusIcon, TrashIcon, TagIcon } from "@/components/icons";

export default function CategoriesPage() {
  const [items, setItems] = useState<ApiCategory[]>([]);
  const [budgets, setBudgets] = useState<ApiBudget[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [adding, setAdding] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Edição de limite mensal
  const [budgetCat, setBudgetCat] = useState<ApiCategory | null>(null);
  const [limitInput, setLimitInput] = useState("");
  const [savingLimit, setSavingLimit] = useState(false);

  async function load() {
    const [cats, b] = await Promise.all([
      api.categories.list(),
      api.budgets.list().catch(() => ({ budgets: [], statuses: [] })),
    ]);
    setItems(cats);
    setBudgets(b.budgets);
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

  function limitOf(catId: string): number | null {
    return budgets.find((b) => b.category_id === catId)?.monthly_limit ?? null;
  }

  function openBudget(c: ApiCategory) {
    setBudgetCat(c);
    const cur = limitOf(c.id);
    setLimitInput(cur ? String(cur) : "");
  }

  async function saveLimit(remove = false) {
    if (!budgetCat) return;
    setSavingLimit(true);
    try {
      const v = remove ? 0 : Number(limitInput.replace(",", "."));
      if (remove || !v || v <= 0) {
        await api.budgets.remove(budgetCat.id);
      } else {
        await api.budgets.set(budgetCat.id, v);
      }
      setBudgetCat(null);
      load();
    } finally {
      setSavingLimit(false);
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
          {list.map((c) => {
            const limit = tone === "expense" ? limitOf(c.id) : null;
            return (
              <li key={c.id}>
                <Card className="flex items-center gap-3 p-3 pl-4">
                  <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", tone === "income" ? "bg-income" : "bg-expense")} />
                  <div className="flex-1 min-w-0">
                    <div className="truncate">{c.name}</div>
                    {tone === "expense" && (
                      <button
                        onClick={() => openBudget(c)}
                        className={cn("text-[11px] cursor-pointer hover:underline", limit ? "text-accent" : "text-faint")}
                      >
                        {limit ? `Limite mensal: ${brl(limit)}` : "Definir limite mensal"}
                      </button>
                    )}
                  </div>
                  <IconButton label="Excluir categoria" onClick={() => setDeleteId(c.id)} className="text-faint hover:text-expense">
                    <TrashIcon size={18} />
                  </IconButton>
                </Card>
              </li>
            );
          })}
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

      <Sheet
        open={budgetCat !== null}
        onClose={() => setBudgetCat(null)}
        title={`Limite mensal — ${budgetCat?.name ?? ""}`}
        footer={
          <>
            {limitOf(budgetCat?.id ?? "") !== null && (
              <Button variant="danger" className="flex-1" loading={savingLimit} onClick={() => saveLimit(true)}>
                Remover
              </Button>
            )}
            <Button className="flex-1" loading={savingLimit} onClick={() => saveLimit(false)}>Salvar</Button>
          </>
        }
      >
        <p className="text-xs text-muted">
          Ao passar de 80% deste valor no mês você recebe um aviso no Telegram e o gráfico do
          painel fica amarelo; ao estourar, fica vermelho.
        </p>
        <Field label="Limite mensal (R$)" htmlFor="cat-limit">
          <Input
            id="cat-limit"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            placeholder="Ex.: 800"
            value={limitInput}
            onChange={(e) => setLimitInput(e.target.value)}
          />
        </Field>
      </Sheet>

      <ConfirmDialog
        open={deleteId !== null}
        title="Excluir categoria?"
        description="As transações ligadas a ela ficarão sem categoria (e o limite, se houver, é removido)."
        confirmLabel="Excluir"
        danger
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteId(null)}
      />
    </div>
  );
}

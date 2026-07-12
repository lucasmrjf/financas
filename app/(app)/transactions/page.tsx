"use client";

import { useEffect, useState } from "react";
import { api, type ApiAccount, type ApiCategory, type ApiTransaction } from "@/lib/api";
import { ymdLocal, formatDateBR } from "@/lib/date";
import {
  Card, StatCard, Button, IconButton, Sheet, Field, Input, Select,
  Money, Spinner, EmptyState, ConfirmDialog,
} from "@/components/ui";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon, TrashIcon, TransactionsIcon } from "@/components/icons";

function monthRange(year: number, month: number) {
  return { start: ymdLocal(new Date(year, month, 1)), end: ymdLocal(new Date(year, month + 1, 1)) };
}

export default function TransactionsPage() {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [loading, setLoading] = useState(true);

  const [txs, setTxs] = useState<ApiTransaction[]>([]);
  const [accounts, setAccounts] = useState<ApiAccount[]>([]);
  const [cats, setCats] = useState<ApiCategory[]>([]);

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(ymdLocal(today));
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [description, setDescription] = useState("");
  const [installments, setInstallments] = useState("1");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function load() {
    const { start, end } = monthRange(year, month);
    const [txList, accList, catList] = await Promise.all([
      api.transactions.list({ start, end }),
      api.accounts.list(),
      api.categories.list(),
    ]);
    setTxs(txList);
    setAccounts(accList);
    setCats(catList);
    if (accList[0] && !accountId) setAccountId(accList[0].id);
    setLoading(false);
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month]);

  function setKindReset(k: "expense" | "income") {
    setKind(k);
    setCategoryId("");
  }

  function resetForm() {
    setEditingId(null);
    setKind("expense");
    setAmount("");
    setDate(ymdLocal(new Date()));
    setCategoryId("");
    setDescription("");
    setInstallments("1");
  }

  function openNew() {
    resetForm();
    if (accounts[0]) setAccountId(accounts[0].id);
    setOpen(true);
  }

  function openEdit(t: ApiTransaction) {
    setEditingId(t.id);
    setKind(t.kind as "expense" | "income");
    setAmount(String(t.amount));
    setDate(t.date);
    setAccountId(t.account_id);
    setCategoryId(t.category_id ?? "");
    setDescription(t.description ?? "");
    setInstallments("1");
    setOpen(true);
  }

  async function save() {
    const amt = Number(amount);
    if (!amt || !accountId) return;
    setSaving(true);
    try {
      const body = {
        kind,
        amount: amt,
        date,
        account_id: accountId,
        category_id: categoryId || null,
        description: description || null,
      };
      if (editingId) {
        await api.transactions.update(editingId, body);
      } else {
        await api.transactions.create({ ...body, installments: Number(installments) || 1 });
      }
      resetForm();
      setOpen(false);
      load();
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await api.transactions.remove(deleteId);
    } finally {
      setDeleting(false);
      setDeleteId(null);
      load();
    }
  }

  const income = txs.filter((t) => t.kind === "income").reduce((s, t) => s + Number(t.amount), 0);
  const expense = txs.filter((t) => t.kind === "expense").reduce((s, t) => s + Number(t.amount), 0);
  const filteredCats = cats.filter((c) => c.kind === kind);
  const monthLabel = new Date(year, month, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const noAccounts = accounts.length === 0;

  function shift(delta: number) {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <IconButton label="Mês anterior" onClick={() => shift(-1)}><ChevronLeftIcon size={20} /></IconButton>
        <span className="capitalize font-semibold">{monthLabel}</span>
        <IconButton label="Próximo mês" onClick={() => shift(1)}><ChevronRightIcon size={20} /></IconButton>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <StatCard label="Entradas"><Money value={income} tone="income" /></StatCard>
        <StatCard label="Saídas"><Money value={expense} tone="expense" /></StatCard>
      </div>

      <Button onClick={openNew} className="w-full" disabled={noAccounts}>
        <PlusIcon size={18} /> Nova transação
      </Button>
      {noAccounts && (
        <p className="text-xs text-faint text-center">Cadastre uma conta antes de lançar transações.</p>
      )}

      {loading ? (
        <div className="flex justify-center py-16 text-accent"><Spinner size={28} /></div>
      ) : txs.length === 0 ? (
        <Card className="mt-2">
          <EmptyState
            icon={<TransactionsIcon size={32} />}
            title="Nenhuma transação neste mês"
            hint="Toque em “Nova transação” para registrar uma entrada ou saída."
          />
        </Card>
      ) : (
        <ul className="space-y-2">
          {txs.map((t) => (
            <li key={t.id}>
              <Card className="flex items-center gap-2 pl-4 pr-2 py-3">
                <button onClick={() => openEdit(t)} className="text-left flex-1 min-w-0 cursor-pointer">
                  <div className="font-medium truncate">
                    {t.description || cats.find((c) => c.id === t.category_id)?.name || "Sem descrição"}
                    {t.installment_number && (
                      <span className="text-xs text-faint"> ({t.installment_number}/{t.installment_total})</span>
                    )}
                  </div>
                  <div className="text-xs text-muted truncate">
                    {formatDateBR(t.date)} · {accounts.find((a) => a.id === t.account_id)?.name ?? "—"}
                  </div>
                </button>
                <Money value={Number(t.amount)} tone={t.kind === "income" ? "income" : "expense"} className="font-semibold shrink-0" />
                <IconButton label="Excluir transação" onClick={() => setDeleteId(t.id)} className="text-faint hover:text-expense shrink-0">
                  <TrashIcon size={18} />
                </IconButton>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Sheet
        open={open}
        onClose={() => { setOpen(false); resetForm(); }}
        title={editingId ? "Editar transação" : "Nova transação"}
        footer={
          <>
            <Button variant="secondary" className="flex-1" onClick={() => { setOpen(false); resetForm(); }}>Cancelar</Button>
            <Button className="flex-1" loading={saving} onClick={save}>Salvar</Button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setKindReset("expense")} className={`min-h-11 rounded-xl font-semibold cursor-pointer transition-colors ${kind === "expense" ? "bg-rose-600 text-white" : "bg-surface-2 border border-border text-muted"}`}>Saída</button>
          <button onClick={() => setKindReset("income")} className={`min-h-11 rounded-xl font-semibold cursor-pointer transition-colors ${kind === "income" ? "bg-emerald-600 text-white" : "bg-surface-2 border border-border text-muted"}`}>Entrada</button>
        </div>

        <Field label="Valor" htmlFor="tx-amount">
          <Input id="tx-amount" type="number" inputMode="decimal" step="0.01" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>

        <Field label="Data" htmlFor="tx-date">
          <Input id="tx-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>

        <Field label="Conta" htmlFor="tx-account">
          <Select id="tx-account" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </Field>

        <Field label="Categoria" htmlFor="tx-category">
          <Select id="tx-category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Sem categoria</option>
            {filteredCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>

        <Field label="Descrição (opcional)" htmlFor="tx-desc">
          <Input id="tx-desc" placeholder="Ex.: mercado, salário…" value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>

        {editingId && (() => {
          const created = txs.find((t) => t.id === editingId)?.created_at;
          if (!created) return null;
          const [d, h] = created.split(" ");
          return (
            <p className="text-[11px] text-faint">
              Lançada em {formatDateBR(d)} às {h} (horário de Brasília).
            </p>
          );
        })()}

        {!editingId && (
          <Field label="Parcelas" htmlFor="tx-inst">
            <Input id="tx-inst" type="number" inputMode="numeric" min="1" placeholder="1 = à vista" value={installments} onChange={(e) => setInstallments(e.target.value)} />
            {Number(installments) > 1 && Number(amount) > 0 && (
              <p className="mt-1 text-xs text-faint">
                Valor é o total — {installments}x de aprox. R$ {(Number(amount) / Number(installments)).toFixed(2).replace(".", ",")}
              </p>
            )}
          </Field>
        )}
      </Sheet>

      <ConfirmDialog
        open={deleteId !== null}
        title="Excluir transação?"
        description="Esta ação não pode ser desfeita."
        confirmLabel="Excluir"
        danger
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteId(null)}
      />
    </div>
  );
}

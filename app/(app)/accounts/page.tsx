"use client";

import { useEffect, useState } from "react";
import { api, type ApiAccount } from "@/lib/api";
import { brl } from "@/lib/format";
import {
  Card, Button, IconButton, Sheet, Field, Input, Select,
  Spinner, EmptyState, ConfirmDialog,
} from "@/components/ui";
import { PlusIcon, PencilIcon, TrashIcon, WalletIcon } from "@/components/icons";

const TYPES = [
  { v: "checking", label: "Conta corrente" },
  { v: "wallet", label: "Carteira" },
  { v: "savings", label: "Poupança" },
  { v: "credit_card", label: "Cartão de crédito" },
];
const typeLabel = (v: string) => TYPES.find((t) => t.v === v)?.label ?? v;

export default function AccountsPage() {
  const [items, setItems] = useState<ApiAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState("checking");
  const [initial, setInitial] = useState("0");
  const [closing, setClosing] = useState("");
  const [due, setDue] = useState("");
  const [limit, setLimit] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function load() {
    setItems(await api.accounts.list());
    setLoading(false);
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  function resetForm() {
    setEditingId(null);
    setName(""); setType("checking"); setInitial("0");
    setClosing(""); setDue(""); setLimit(""); setErr(null);
  }

  function openNew() {
    resetForm();
    setOpen(true);
  }

  function openEdit(a: ApiAccount) {
    setEditingId(a.id);
    setName(a.name);
    setType(a.type);
    setInitial(String(a.initial_balance));
    setClosing(a.closing_day != null ? String(a.closing_day) : "");
    setDue(a.due_day != null ? String(a.due_day) : "");
    setLimit(a.credit_limit != null ? String(a.credit_limit) : "");
    setErr(null);
    setOpen(true);
  }

  async function save() {
    setErr(null);
    if (!name.trim()) { setErr("Preencha o nome."); return; }
    setSaving(true);
    const isCard = type === "credit_card";
    const body = {
      name: name.trim(),
      type,
      initial_balance: Number(initial) || 0,
      closing_day: isCard ? Number(closing) || null : null,
      due_day: isCard ? Number(due) || null : null,
      credit_limit: isCard ? Number(limit) || null : null,
    };
    try {
      if (editingId) await api.accounts.update(editingId, body);
      else await api.accounts.create(body);
      resetForm();
      setOpen(false);
      load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erro ao salvar.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await api.accounts.remove(deleteId);
    } finally {
      setDeleting(false);
      setDeleteId(null);
      load();
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold tracking-tight">Contas</h2>
        <Button onClick={openNew}><PlusIcon size={18} /> Nova</Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16 text-accent"><Spinner size={28} /></div>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<WalletIcon size={32} />}
            title="Nenhuma conta ainda"
            hint="Cadastre contas, carteiras e cartões para organizar seus lançamentos."
            action={<Button onClick={openNew}><PlusIcon size={18} /> Criar conta</Button>}
          />
        </Card>
      ) : (
        <ul className="space-y-2">
          {items.map((a) => (
            <li key={a.id}>
              <Card className="flex items-center gap-3 p-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-2 text-accent shrink-0">
                  <WalletIcon size={20} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">{a.name}</div>
                  <div className="text-xs text-muted truncate">
                    {typeLabel(a.type)} · saldo inicial {brl(Number(a.initial_balance))}
                  </div>
                </div>
                <IconButton label="Editar conta" onClick={() => openEdit(a)}><PencilIcon size={18} /></IconButton>
                <IconButton label="Excluir conta" onClick={() => setDeleteId(a.id)} className="text-faint hover:text-expense"><TrashIcon size={18} /></IconButton>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Sheet
        open={open}
        onClose={() => { setOpen(false); resetForm(); }}
        title={editingId ? "Editar conta" : "Nova conta"}
        footer={
          <>
            <Button variant="secondary" className="flex-1" onClick={() => { setOpen(false); resetForm(); }}>Cancelar</Button>
            <Button className="flex-1" loading={saving} onClick={save}>Salvar</Button>
          </>
        }
      >
        <Field label="Nome" htmlFor="acc-name">
          <Input id="acc-name" placeholder="Ex.: Nubank, Carteira…" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>

        <Field label="Tipo" htmlFor="acc-type">
          <Select id="acc-type" value={type} onChange={(e) => setType(e.target.value)}>
            {TYPES.map((t) => <option key={t.v} value={t.v}>{t.label}</option>)}
          </Select>
        </Field>

        <Field label="Saldo inicial" htmlFor="acc-initial">
          <Input id="acc-initial" type="number" inputMode="decimal" step="0.01" placeholder="0,00" value={initial} onChange={(e) => setInitial(e.target.value)} />
        </Field>

        {type === "credit_card" && (
          <div className="grid grid-cols-2 gap-2">
            <Field label="Dia fechamento" htmlFor="acc-closing">
              <Input id="acc-closing" type="number" inputMode="numeric" min="1" max="31" placeholder="Ex.: 5" value={closing} onChange={(e) => setClosing(e.target.value)} />
            </Field>
            <Field label="Dia vencimento" htmlFor="acc-due">
              <Input id="acc-due" type="number" inputMode="numeric" min="1" max="31" placeholder="Ex.: 12" value={due} onChange={(e) => setDue(e.target.value)} />
            </Field>
            <div className="col-span-2">
              <Field label="Limite" htmlFor="acc-limit">
                <Input id="acc-limit" type="number" inputMode="decimal" step="0.01" placeholder="0,00" value={limit} onChange={(e) => setLimit(e.target.value)} />
              </Field>
            </div>
          </div>
        )}

        {err && <p className="text-sm text-expense">{err}</p>}
      </Sheet>

      <ConfirmDialog
        open={deleteId !== null}
        title="Excluir conta?"
        description="A conta e todas as transações dela serão excluídas. Esta ação não pode ser desfeita."
        confirmLabel="Excluir"
        danger
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteId(null)}
      />
    </div>
  );
}

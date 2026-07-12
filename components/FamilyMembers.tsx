"use client";

import { useEffect, useState } from "react";
import { api, type ApiFamilyMember } from "@/lib/api";
import { Card, Button, Field, Input } from "./ui";

/**
 * Acessos da família: lista quem tem login e permite ao dono criar um novo
 * (ex.: um login para a mãe usar o mesmo painel, com as mesmas contas).
 */
export function FamilyMembers() {
  const [members, setMembers] = useState<ApiFamilyMember[]>([]);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  function load() {
    api.family.members().then(setMembers).catch(() => {});
  }
  useEffect(() => {
    load();
  }, []);

  async function add() {
    setErr(null);
    setOkMsg(null);
    if (!email.includes("@") || password.length < 6) {
      setErr("Informe um email válido e senha com pelo menos 6 caracteres.");
      return;
    }
    setSaving(true);
    try {
      await api.family.addMember(email.trim(), password);
      setOkMsg(`Acesso criado para ${email.trim()}. É só entrar com esse email e senha.`);
      setEmail("");
      setPassword("");
      setOpen(false);
      load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erro ao criar acesso.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="p-4 space-y-3">
      <div className="text-sm font-semibold">Acessos da família</div>
      <p className="text-xs text-muted">
        Quem entra com estes logins vê e lança nas mesmas contas desta família.
      </p>

      <ul className="space-y-1.5">
        {members.map((m) => (
          <li key={m.user_id} className="flex justify-between items-center text-sm">
            <span className="text-muted truncate">{m.email}</span>
            <span className="text-[11px] text-faint shrink-0 ml-2">{m.role === "owner" ? "dono" : "membro"}</span>
          </li>
        ))}
      </ul>

      {okMsg && <p className="text-xs text-income">{okMsg}</p>}
      {err && <p className="text-xs text-expense">{err}</p>}

      {open ? (
        <div className="space-y-3">
          <Field label="Email" htmlFor="fm-email">
            <Input id="fm-email" type="email" placeholder="email@exemplo.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Senha (mín. 6 caracteres)" htmlFor="fm-pass">
            <Input id="fm-pass" type="password" placeholder="••••••" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => { setOpen(false); setErr(null); }}>Cancelar</Button>
            <Button className="flex-1" loading={saving} onClick={add}>Criar acesso</Button>
          </div>
        </div>
      ) : (
        <Button variant="secondary" className="w-full" onClick={() => { setOpen(true); setOkMsg(null); }}>
          Criar acesso para outra pessoa
        </Button>
      )}
    </Card>
  );
}

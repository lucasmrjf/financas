"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { Button, Field, Input, IconButton } from "@/components/ui";
import { EyeIcon, EyeOffIcon, WalletIcon } from "@/components/icons";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMsg(null);
    try {
      if (mode === "signup") {
        await api.auth.signup(email, password);
      } else {
        await api.auth.login(email, password);
      }
      router.push("/");
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : "Erro ao entrar." });
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh flex items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-accent-fg mb-4">
            <WalletIcon size={28} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Finanças</h1>
          <p className="text-sm text-muted mt-1">
            {mode === "login" ? "Entre para continuar" : "Crie sua conta"}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Field label="Email" htmlFor="email">
            <Input
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="voce@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </Field>

          <Field label="Senha" htmlFor="password">
            <div className="relative">
              <Input
                id="password"
                type={showPw ? "text" : "password"}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                className="pr-12"
              />
              <IconButton
                label={showPw ? "Ocultar senha" : "Mostrar senha"}
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="absolute right-0 top-0"
              >
                {showPw ? <EyeOffIcon size={20} /> : <EyeIcon size={20} />}
              </IconButton>
            </div>
          </Field>

          <Button type="submit" loading={loading} className="w-full">
            {mode === "login" ? "Entrar" : "Cadastrar"}
          </Button>

          {msg && (
            <p role="alert" className={`text-sm ${msg.ok ? "text-income" : "text-expense"}`}>
              {msg.text}
            </p>
          )}

          <button
            type="button"
            onClick={() => {
              setMode(mode === "login" ? "signup" : "login");
              setMsg(null);
            }}
            className="w-full text-sm text-muted hover:text-fg transition-colors py-2 cursor-pointer"
          >
            {mode === "login" ? "Não tem conta? Cadastrar" : "Já tem conta? Entrar"}
          </button>
        </form>
      </div>
    </div>
  );
}

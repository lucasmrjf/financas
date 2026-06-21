"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { Card, Button } from "./ui";

export function TelegramConnect() {
  const [code, setCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function generate() {
    setLoading(true);
    setErr(null);
    try {
      setCode(await api.telegramLink());
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erro ao gerar código.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="p-4 space-y-3">
      <div className="text-sm font-semibold">Conectar Telegram</div>
      <p className="text-xs text-muted">
        Gere um código e, no seu bot do Telegram, envie:{" "}
        <span className="text-fg">/conectar SEU_CODIGO</span>. Depois é só conversar com o assistente por lá.
      </p>

      {code && (
        <div className="rounded-xl bg-surface-2 border border-border px-4 py-3 text-center">
          <div className="text-2xl font-bold tracking-[0.3em] tnum">{code}</div>
          <div className="text-[11px] text-faint mt-1">expira em 15 minutos</div>
        </div>
      )}

      {err && <p className="text-xs text-expense">{err}</p>}

      <Button variant="secondary" onClick={generate} loading={loading} className="w-full">
        {code ? "Gerar novo código" : "Gerar código"}
      </Button>
    </Card>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { brl } from "@/lib/format";
import { ymdLocal, parseLocalDate } from "@/lib/date";
import { Card, StatCard, SegmentedControl, Money, Spinner, EmptyState, Input } from "@/components/ui";
import { TelegramConnect } from "@/components/TelegramConnect";
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, CartesianGrid,
} from "recharts";

type Tx = { amount: number; kind: string; date: string; category_id: string | null; account_id: string };
type Account = { id: string; name: string; initial_balance: number };
type Category = { id: string; name: string; kind: string };

const PIE_COLORS = ["#34d399", "#22d3ee", "#60a5fa", "#818cf8", "#a78bfa", "#e879f9", "#fb7185", "#fb923c", "#fbbf24", "#a3e635", "#2dd4bf", "#f472b6"];

// Cores alinhadas aos tokens do design system
const C = {
  income: "#34d399",
  expense: "#fb7185",
  saldo: "#10b981",
  warning: "#fbbf24",
  grid: "#26282d",
  axis: "#71717a",
  tooltipBg: "#1c1e22",
  tooltipBorder: "#34373d",
};
const tooltipStyle = { background: C.tooltipBg, border: `1px solid ${C.tooltipBorder}`, borderRadius: 12, fontSize: 12 };
const compactFmt = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });

function shortMonth(d: Date) { return d.toLocaleDateString("pt-BR", { month: "short" }); }
function monthYear(d: Date) { return d.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }); }

type Preset = "mes" | "3m" | "6m" | "12m" | "ano" | "custom";

export default function DashboardPage() {
  const today = new Date();
  const [loading, setLoading] = useState(true);
  const [preset, setPreset] = useState<Preset>("mes");
  const [customStart, setCustomStart] = useState(ymdLocal(new Date(today.getFullYear(), today.getMonth(), 1)));
  const [customEnd, setCustomEnd] = useState(ymdLocal(new Date(today.getFullYear(), today.getMonth() + 1, 0)));
  const [catChart, setCatChart] = useState<"bar" | "pie">("pie");
  const [trendChart, setTrendChart] = useState<"bar" | "line">("bar");

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [allTxs, setAllTxs] = useState<Tx[]>([]);

  useEffect(() => {
    api.dashboard
      .get()
      .then((d) => {
        setAccounts(d.accounts);
        setCats(d.categories);
        setAllTxs(d.transactions);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  // Período selecionado
  const { startDate, endDate, monthsInRange } = useMemo(() => {
    let s: Date, e: Date;
    if (preset === "mes") {
      s = new Date(today.getFullYear(), today.getMonth(), 1);
      e = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    } else if (preset === "3m") {
      s = new Date(today.getFullYear(), today.getMonth() - 2, 1);
      e = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    } else if (preset === "6m") {
      s = new Date(today.getFullYear(), today.getMonth() - 5, 1);
      e = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    } else if (preset === "12m") {
      s = new Date(today.getFullYear(), today.getMonth() - 11, 1);
      e = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    } else if (preset === "ano") {
      s = new Date(today.getFullYear(), 0, 1);
      e = new Date(today.getFullYear() + 1, 0, 1);
    } else {
      s = parseLocalDate(customStart);
      e = parseLocalDate(customEnd);
      e.setDate(e.getDate() + 1);
    }
    const months: Date[] = [];
    const cur = new Date(s.getFullYear(), s.getMonth(), 1);
    while (cur < e) {
      months.push(new Date(cur));
      cur.setMonth(cur.getMonth() + 1);
    }
    return { startDate: s, endDate: e, monthsInRange: months };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, customStart, customEnd]);

  const inRange = (t: Tx) => { const d = parseLocalDate(t.date); return d >= startDate && d < endDate; };
  const rangeTxs = allTxs.filter(inRange);
  const pastTxs = allTxs.filter((t) => parseLocalDate(t.date) < endDate);

  const income = rangeTxs.filter((t) => t.kind === "income").reduce((s, t) => s + Number(t.amount), 0);
  const expense = rangeTxs.filter((t) => t.kind === "expense").reduce((s, t) => s + Number(t.amount), 0);

  const totalBalance = accounts.reduce((sum, a) => {
    const net = pastTxs.filter((t) => t.account_id === a.id).reduce((s, t) => s + (t.kind === "income" ? Number(t.amount) : -Number(t.amount)), 0);
    return sum + Number(a.initial_balance) + net;
  }, 0);

  // Série de evolução por mês do período
  const monthSeries = monthsInRange.map((d) => {
    const ms = d;
    const me = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    const txs = allTxs.filter((t) => { const td = parseLocalDate(t.date); return td >= ms && td < me; });
    const inc = txs.filter((t) => t.kind === "income").reduce((s, t) => s + Number(t.amount), 0);
    const exp = txs.filter((t) => t.kind === "expense").reduce((s, t) => s + Number(t.amount), 0);
    return { mes: shortMonth(d), Entradas: Number(inc.toFixed(2)), Saídas: Number(exp.toFixed(2)) };
  });

  // Saldo acumulado por mês do período
  const initialSum = accounts.reduce((s, a) => s + Number(a.initial_balance), 0);
  const saldoSeries = monthsInRange.map((d) => {
    const me = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    const net = allTxs.filter((t) => parseLocalDate(t.date) < me).reduce((s, t) => s + (t.kind === "income" ? Number(t.amount) : -Number(t.amount)), 0);
    return { mes: shortMonth(d), Saldo: Number((initialSum + net).toFixed(2)) };
  });

  // Compromissos futuros (sempre próx. 6 meses, independente do filtro)
  const future = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() + 1 + i, 1);
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    const exp = allTxs.filter((t) => t.kind === "expense").filter((t) => { const td = parseLocalDate(t.date); return td >= d && td < end; }).reduce((s, t) => s + Number(t.amount), 0);
    return { mes: monthYear(d), valor: Number(exp.toFixed(2)) };
  });
  const hasFuture = future.some((f) => f.valor > 0);

  // Gastos por categoria (no período)
  const byCat = cats
    .filter((c) => c.kind === "expense")
    .map((c) => ({ name: c.name, value: rangeTxs.filter((t) => t.category_id === c.id && t.kind === "expense").reduce((s, t) => s + Number(t.amount), 0) }))
    .filter((x) => x.value > 0)
    .sort((a, b) => b.value - a.value);
  const maxCat = byCat[0]?.value || 1;

  const periodLabel = preset === "mes" ? today.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })
    : preset === "custom" ? `${parseLocalDate(customStart).toLocaleDateString("pt-BR")} → ${parseLocalDate(customEnd).toLocaleDateString("pt-BR")}`
    : { "3m": "Últimos 3 meses", "6m": "Últimos 6 meses", "12m": "Últimos 12 meses", "ano": `Ano de ${today.getFullYear()}` }[preset];

  if (loading) {
    return (
      <div className="flex justify-center py-20 text-accent">
        <Spinner size={28} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Seletor de período */}
      <div className="space-y-2">
        <SegmentedControl<Preset>
          size="sm"
          value={preset}
          onChange={setPreset}
          options={[
            { value: "mes", label: "Mês" },
            { value: "3m", label: "3m" },
            { value: "6m", label: "6m" },
            { value: "12m", label: "12m" },
            { value: "ano", label: "Ano" },
            { value: "custom", label: "Personalizado" },
          ]}
          className="w-full"
        />
        {preset === "custom" && (
          <div className="flex gap-2">
            <Input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} className="text-xs" />
            <Input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} className="text-xs" />
          </div>
        )}
        <p className="text-xs text-faint capitalize">{periodLabel}</p>
      </div>

      {/* Hero saldo */}
      <Card className="p-5">
        <div className="text-xs text-muted">Saldo total</div>
        <div className={`mt-1 text-3xl font-bold tnum ${totalBalance >= 0 ? "text-fg" : "text-expense"}`}>
          {brl(totalBalance)}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <StatCard label="Entradas"><Money value={income} tone="income" /></StatCard>
        <StatCard label="Saídas"><Money value={expense} tone="expense" /></StatCard>
      </div>

      {/* Tendência */}
      {monthSeries.length > 1 && (
        <Card className="p-4">
          <div className="flex justify-between items-center mb-3 gap-2">
            <div className="text-sm font-semibold">Entradas vs Saídas</div>
            <SegmentedControl
              size="sm"
              value={trendChart}
              onChange={setTrendChart}
              options={[{ value: "bar", label: "Barras" }, { value: "line", label: "Linha" }]}
            />
          </div>
          <ResponsiveContainer width="100%" height={180}>
            {trendChart === "bar" ? (
              <BarChart data={monthSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke={C.grid} />
                <XAxis dataKey="mes" stroke={C.axis} fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke={C.axis} fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => compactFmt.format(v)} width={44} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => brl(Number(v))} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Entradas" fill={C.income} radius={[4, 4, 0, 0]} />
                <Bar dataKey="Saídas" fill={C.expense} radius={[4, 4, 0, 0]} />
              </BarChart>
            ) : (
              <LineChart data={monthSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke={C.grid} />
                <XAxis dataKey="mes" stroke={C.axis} fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke={C.axis} fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => compactFmt.format(v)} width={44} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => brl(Number(v))} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="Entradas" stroke={C.income} strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="Saídas" stroke={C.expense} strokeWidth={2} dot={false} />
              </LineChart>
            )}
          </ResponsiveContainer>
        </Card>
      )}

      {monthSeries.length > 1 && (
        <Card className="p-4">
          <div className="text-sm font-semibold mb-3">Evolução do saldo</div>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={saldoSeries}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.grid} />
              <XAxis dataKey="mes" stroke={C.axis} fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke={C.axis} fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => compactFmt.format(v)} width={44} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => brl(Number(v))} />
              <Line type="monotone" dataKey="Saldo" stroke={C.saldo} strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      )}

      {/* Compromissos futuros */}
      <Card className="p-4">
        <div className="text-sm font-semibold mb-3">Compromissos futuros (próx. 6 meses)</div>
        {hasFuture ? (
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={future}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.grid} />
              <XAxis dataKey="mes" stroke={C.axis} fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke={C.axis} fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => compactFmt.format(v)} width={44} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => brl(Number(v))} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
              <Bar dataKey="valor" fill={C.warning} name="Comprometido" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p className="text-xs text-faint">Nenhum gasto futuro lançado.</p>
        )}
      </Card>

      {/* Categorias */}
      <Card className="p-4">
        <div className="flex justify-between items-center mb-3 gap-2">
          <div className="text-sm font-semibold">Gastos por categoria</div>
          <SegmentedControl
            size="sm"
            value={catChart}
            onChange={setCatChart}
            options={[{ value: "pie", label: "Pizza" }, { value: "bar", label: "Barras" }]}
          />
        </div>

        {byCat.length === 0 ? (
          <p className="text-xs text-faint">Nenhuma saída categorizada neste período.</p>
        ) : catChart === "pie" ? (
          <>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={byCat} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={(e) => `${e.name ?? ""} ${((Number(e.percent) || 0) * 100).toFixed(0)}%`} labelLine={false} fontSize={10} stroke="none">
                  {byCat.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => brl(Number(v))} />
              </PieChart>
            </ResponsiveContainer>
            <ul className="text-xs space-y-2 mt-2">
              {byCat.map((c, i) => (
                <li key={c.name} className="flex justify-between items-center">
                  <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm shrink-0" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />{c.name}</span>
                  <Money value={c.value} className="text-muted" />
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="space-y-3">
            {byCat.map((c, i) => (
              <div key={c.name}>
                <div className="flex justify-between text-xs mb-1">
                  <span>{c.name}</span>
                  <Money value={c.value} className="text-muted" />
                </div>
                <div className="h-2 bg-surface-2 rounded-full overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${(c.value / maxCat) * 100}%`, background: PIE_COLORS[i % PIE_COLORS.length] }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Contas */}
      <Card className="p-4 space-y-3">
        <div className="text-sm font-semibold">Contas</div>
        {accounts.length === 0 ? (
          <EmptyState title="Nenhuma conta ainda" hint="Cadastre suas contas na aba Contas." />
        ) : (
          accounts.map((a) => {
            const net = pastTxs.filter((t) => t.account_id === a.id).reduce((s, t) => s + (t.kind === "income" ? Number(t.amount) : -Number(t.amount)), 0);
            const bal = Number(a.initial_balance) + net;
            return (
              <div key={a.id} className="flex justify-between text-sm">
                <span className="text-muted">{a.name}</span>
                <Money value={bal} tone="auto" />
              </div>
            );
          })
        )}
      </Card>

      <TelegramConnect />
    </div>
  );
}

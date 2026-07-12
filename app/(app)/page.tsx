"use client";

import { useEffect, useMemo, useState } from "react";
import { api, type ApiBudget } from "@/lib/api";
import { brl } from "@/lib/format";
import { ymdLocal, parseLocalDate } from "@/lib/date";
import { Card, StatCard, SegmentedControl, Money, Spinner, EmptyState, Input, IconButton, cn } from "@/components/ui";
import { TelegramConnect } from "@/components/TelegramConnect";
import { FamilyMembers } from "@/components/FamilyMembers";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/icons";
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
  over: "#f43f5e",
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

/** Situação de uma categoria frente ao limite mensal. */
function budgetStatus(spent: number, limit: number): "ok" | "warning" | "over" {
  if (spent >= limit) return "over";
  if (spent >= limit * 0.8) return "warning";
  return "ok";
}

export default function DashboardPage() {
  const today = new Date();
  const [loading, setLoading] = useState(true);
  const [preset, setPreset] = useState<Preset>("mes");
  // Mês de referência quando o preset é "mes" (navegável com ← →)
  const [refYear, setRefYear] = useState(today.getFullYear());
  const [refMonth, setRefMonth] = useState(today.getMonth());
  const [customStart, setCustomStart] = useState(ymdLocal(new Date(today.getFullYear(), today.getMonth(), 1)));
  const [customEnd, setCustomEnd] = useState(ymdLocal(new Date(today.getFullYear(), today.getMonth() + 1, 0)));
  const [catChart, setCatChart] = useState<"bar" | "pie">("bar");
  const [trendChart, setTrendChart] = useState<"bar" | "line">("bar");

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [allTxs, setAllTxs] = useState<Tx[]>([]);
  const [budgets, setBudgets] = useState<ApiBudget[]>([]);

  useEffect(() => {
    Promise.all([api.dashboard.get(), api.budgets.list().catch(() => ({ budgets: [], statuses: [] }))])
      .then(([d, b]) => {
        setAccounts(d.accounts);
        setCats(d.categories);
        setAllTxs(d.transactions);
        setBudgets(b.budgets);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  // Período selecionado
  const { startDate, endDate, monthsInRange } = useMemo(() => {
    let s: Date, e: Date;
    if (preset === "mes") {
      s = new Date(refYear, refMonth, 1);
      e = new Date(refYear, refMonth + 1, 1);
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
  }, [preset, refYear, refMonth, customStart, customEnd]);

  const inRange = (t: Tx) => { const d = parseLocalDate(t.date); return d >= startDate && d < endDate; };
  const rangeTxs = allTxs.filter(inRange);

  // ⚠️ Só o período selecionado entra nas somas de Entradas/Saídas.
  const income = rangeTxs.filter((t) => t.kind === "income").reduce((s, t) => s + Number(t.amount), 0);
  const expense = rangeTxs.filter((t) => t.kind === "expense").reduce((s, t) => s + Number(t.amount), 0);

  // Comparação com o mês anterior (apenas na visão de mês)
  const prevExpense = useMemo(() => {
    if (preset !== "mes") return null;
    const ps = new Date(refYear, refMonth - 1, 1);
    const pe = new Date(refYear, refMonth, 1);
    return allTxs
      .filter((t) => t.kind === "expense")
      .filter((t) => { const d = parseLocalDate(t.date); return d >= ps && d < pe; })
      .reduce((s, t) => s + Number(t.amount), 0);
  }, [preset, refYear, refMonth, allTxs]);
  const expenseDelta = prevExpense && prevExpense > 0 ? ((expense - prevExpense) / prevExpense) * 100 : null;

  // Saldo total REAL de hoje (não muda com o filtro de período).
  const endOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const untilTodayTxs = allTxs.filter((t) => parseLocalDate(t.date) < endOfToday);
  const totalBalance = accounts.reduce((sum, a) => {
    const net = untilTodayTxs.filter((t) => t.account_id === a.id).reduce((s, t) => s + (t.kind === "income" ? Number(t.amount) : -Number(t.amount)), 0);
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

  // Gastos por categoria (no período) + limite mensal, quando definido.
  // O limite só é comparável na visão de UM mês; em períodos maiores ele fica oculto.
  const limitsVisible = preset === "mes";
  const byCat = cats
    .filter((c) => c.kind === "expense")
    .map((c) => {
      const value = rangeTxs.filter((t) => t.category_id === c.id && t.kind === "expense").reduce((s, t) => s + Number(t.amount), 0);
      const limit = limitsVisible ? (budgets.find((b) => b.category_id === c.id)?.monthly_limit ?? null) : null;
      return { id: c.id, name: c.name, value, limit };
    })
    .filter((x) => x.value > 0 || x.limit)
    .sort((a, b) => b.value - a.value);
  const maxCat = Math.max(...byCat.map((c) => c.value), 1);
  const alerts = byCat.filter((c) => c.limit && budgetStatus(c.value, c.limit) !== "ok");

  const refLabel = new Date(refYear, refMonth, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const periodLabel = preset === "mes" ? refLabel
    : preset === "custom" ? `${parseLocalDate(customStart).toLocaleDateString("pt-BR")} → ${parseLocalDate(customEnd).toLocaleDateString("pt-BR")}`
    : { "3m": "Últimos 3 meses", "6m": "Últimos 6 meses", "12m": "Últimos 12 meses", "ano": `Ano de ${today.getFullYear()}` }[preset];

  function shiftMonth(delta: number) {
    const d = new Date(refYear, refMonth + delta, 1);
    setRefYear(d.getFullYear());
    setRefMonth(d.getMonth());
  }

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
        {preset === "mes" ? (
          <div className="flex items-center justify-between">
            <IconButton label="Mês anterior" onClick={() => shiftMonth(-1)}><ChevronLeftIcon size={20} /></IconButton>
            <span className="capitalize font-semibold text-sm">{refLabel}</span>
            <IconButton label="Próximo mês" onClick={() => shiftMonth(1)}><ChevronRightIcon size={20} /></IconButton>
          </div>
        ) : (
          <p className="text-xs text-faint capitalize">{periodLabel}</p>
        )}
      </div>

      {/* Alertas de limite do mês */}
      {limitsVisible && alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((a) => {
            const st = budgetStatus(a.value, a.limit!);
            const pct = Math.round((a.value / a.limit!) * 100);
            return (
              <div
                key={a.id}
                className={cn(
                  "rounded-xl border px-4 py-3 text-sm",
                  st === "over" ? "border-rose-500/40 bg-rose-500/10 text-rose-300" : "border-amber-500/40 bg-amber-500/10 text-amber-300",
                )}
              >
                {st === "over"
                  ? <>🚨 <b>{a.name}</b> estourou o limite: {brl(a.value)} de {brl(a.limit!)} ({pct}%)</>
                  : <>⚠️ <b>{a.name}</b> em {pct}% do limite ({brl(a.value)} de {brl(a.limit!)})</>}
              </div>
            );
          })}
        </div>
      )}

      {/* Hero saldo — sempre o saldo real de hoje */}
      <Card className="p-5">
        <div className="text-xs text-muted">Saldo total hoje</div>
        <div className={`mt-1 text-3xl font-bold tnum ${totalBalance >= 0 ? "text-fg" : "text-expense"}`}>
          {brl(totalBalance)}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <StatCard label={`Entradas · ${preset === "mes" ? "mês" : "período"}`}><Money value={income} tone="income" /></StatCard>
        <StatCard label={`Saídas · ${preset === "mes" ? "mês" : "período"}`}>
          <Money value={expense} tone="expense" />
          {expenseDelta !== null && Math.abs(expenseDelta) >= 1 && (
            <div className={cn("text-[11px] font-medium mt-0.5", expenseDelta > 0 ? "text-expense" : "text-income")}>
              {expenseDelta > 0 ? "▲" : "▼"} {Math.abs(expenseDelta).toFixed(0)}% vs mês anterior
            </div>
          )}
        </StatCard>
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

      {/* Categorias */}
      <Card className="p-4">
        <div className="flex justify-between items-center mb-3 gap-2">
          <div className="text-sm font-semibold">Gastos por categoria</div>
          <SegmentedControl
            size="sm"
            value={catChart}
            onChange={setCatChart}
            options={[{ value: "bar", label: "Barras" }, { value: "pie", label: "Pizza" }]}
          />
        </div>

        {byCat.length === 0 ? (
          <p className="text-xs text-faint">Nenhuma saída categorizada neste período.</p>
        ) : catChart === "pie" ? (
          <>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={byCat.filter((c) => c.value > 0)} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={(e) => `${e.name ?? ""} ${((Number(e.percent) || 0) * 100).toFixed(0)}%`} labelLine={false} fontSize={10} stroke="none">
                  {byCat.filter((c) => c.value > 0).map((c, i) => {
                    const st = c.limit ? budgetStatus(c.value, c.limit) : "ok";
                    const fill = st === "over" ? C.over : st === "warning" ? C.warning : PIE_COLORS[i % PIE_COLORS.length];
                    return <Cell key={c.id} fill={fill} />;
                  })}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => brl(Number(v))} />
              </PieChart>
            </ResponsiveContainer>
            <ul className="text-xs space-y-2 mt-2">
              {byCat.filter((c) => c.value > 0).map((c, i) => {
                const st = c.limit ? budgetStatus(c.value, c.limit) : "ok";
                const swatch = st === "over" ? C.over : st === "warning" ? C.warning : PIE_COLORS[i % PIE_COLORS.length];
                return (
                  <li key={c.id} className="flex justify-between items-center">
                    <span className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-sm shrink-0" style={{ background: swatch }} />
                      {c.name}
                      {st === "over" && <span className="text-rose-400">🚨</span>}
                      {st === "warning" && <span className="text-amber-400">⚠️</span>}
                    </span>
                    <Money value={c.value} className="text-muted" />
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <div className="space-y-3">
            {byCat.map((c, i) => {
              const st = c.limit ? budgetStatus(c.value, c.limit) : "ok";
              const barColor = st === "over" ? C.over : st === "warning" ? C.warning : PIE_COLORS[i % PIE_COLORS.length];
              // Com limite, a barra é proporcional ao limite (100% = limite); sem, ao maior gasto.
              const widthPct = c.limit ? Math.min((c.value / c.limit) * 100, 100) : (c.value / maxCat) * 100;
              return (
                <div key={c.id}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="flex items-center gap-1.5">
                      {c.name}
                      {st === "over" && <span className="text-rose-400 font-semibold">estourou</span>}
                      {st === "warning" && <span className="text-amber-400 font-semibold">{Math.round((c.value / c.limit!) * 100)}%</span>}
                    </span>
                    <span className="text-muted tnum">
                      {brl(c.value)}
                      {c.limit ? <span className="text-faint"> / {brl(c.limit)}</span> : null}
                    </span>
                  </div>
                  <div className="h-2 bg-surface-2 rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${widthPct}%`, background: barColor }} />
                  </div>
                </div>
              );
            })}
            {limitsVisible && budgets.length === 0 && (
              <p className="text-[11px] text-faint">
                Dica: defina limites mensais por categoria na aba Categorias para receber alertas aqui e no Telegram.
              </p>
            )}
          </div>
        )}
      </Card>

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

      {/* Contas — saldo real até hoje */}
      <Card className="p-4 space-y-3">
        <div className="text-sm font-semibold">Contas</div>
        {accounts.length === 0 ? (
          <EmptyState title="Nenhuma conta ainda" hint="Cadastre suas contas na aba Contas." />
        ) : (
          accounts.map((a) => {
            const net = untilTodayTxs.filter((t) => t.account_id === a.id).reduce((s, t) => s + (t.kind === "income" ? Number(t.amount) : -Number(t.amount)), 0);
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

      <FamilyMembers />
      <TelegramConnect />
    </div>
  );
}

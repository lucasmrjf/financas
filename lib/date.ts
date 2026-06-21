/**
 * Helpers de data SEM conversão para UTC.
 *
 * Bug que isto corrige: `new Date(...).toISOString().slice(0,10)` converte para UTC.
 * No horário do Brasil (UTC−3), à noite a data "pulava" para o dia seguinte e as
 * comparações de período ficavam desalinhadas. Aqui usamos sempre os componentes locais.
 */

/** Data -> "YYYY-MM-DD" usando o fuso local. */
export function ymdLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** "YYYY-MM-DD" -> Date à meia-noite local (sem deslocamento de fuso). */
export function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** "YYYY-MM-DD" -> "dd/mm/aaaa". */
export function formatDateBR(s: string): string {
  return parseLocalDate(s).toLocaleDateString("pt-BR");
}

/**
 * "Hoje" no fuso de São Paulo, como "YYYY-MM-DD".
 * Necessário no servidor (Vercel roda em UTC) para o agente lançar na data certa.
 */
export function todayInSaoPaulo(): string {
  // en-CA gera diretamente o formato YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

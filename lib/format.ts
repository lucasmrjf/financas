const brlFmt = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

/** Formata um número como moeda brasileira (R$). */
export function brl(n: number): string {
  return brlFmt.format(Number.isFinite(n) ? n : 0);
}

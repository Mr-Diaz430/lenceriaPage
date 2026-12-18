const GROUPER = new Intl.NumberFormat("es-AR", {
  useGrouping: true,
  maximumFractionDigits: 0,
});

/**
 * Argentine peso formatting for integer cents: `2490000` -> `$24.900`.
 *
 * Cents are dropped at `.00` because every catalogue price is round pesos, and
 * shown with a comma only when a price really carries cents.
 */
export function formatArs(cents: number): string {
  const rounded = Math.round(cents);
  const sign = rounded < 0 ? "-" : "";
  const absolute = Math.abs(rounded);
  const pesos = Math.trunc(absolute / 100);
  const remainder = absolute % 100;
  const grouped = GROUPER.format(pesos);

  return remainder === 0
    ? `${sign}$${grouped}`
    : `${sign}$${grouped},${String(remainder).padStart(2, "0")}`;
}

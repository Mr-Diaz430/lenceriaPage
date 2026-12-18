export type CartLine = {
  variantId: number;
  quantity: number;
};

/** Provisional ceiling per line while stock handling is delegated to Stage 2 (S6). */
export const MAX_QUANTITY_PER_LINE = 10;

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function clampQuantity(quantity: number): number {
  return Math.min(Math.max(1, Math.trunc(quantity)), MAX_QUANTITY_PER_LINE);
}

/**
 * Accepts anything (localStorage, a form body, a server action payload) and keeps
 * only well formed lines. Duplicated variants are merged instead of repeated.
 */
export function sanitizeCart(value: unknown): CartLine[] {
  if (!Array.isArray(value)) return [];

  const lines: CartLine[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const { variantId, quantity } = entry as Partial<CartLine>;
    if (!isPositiveInteger(variantId) || !isPositiveInteger(quantity)) continue;

    const existing = lines.find((line) => line.variantId === variantId);
    if (existing) {
      existing.quantity = clampQuantity(existing.quantity + quantity);
      continue;
    }
    lines.push({ variantId, quantity: clampQuantity(quantity) });
  }

  return lines;
}

/** Reads whatever sits in localStorage without letting a broken entry block a purchase. */
export function parseStoredCart(raw: string | null): CartLine[] {
  if (!raw) return [];
  try {
    return sanitizeCart(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function serializeCart(lines: CartLine[]): string {
  return JSON.stringify(lines);
}

export function addLine(lines: CartLine[], variantId: number, quantity = 1): CartLine[] {
  const existing = lines.find((line) => line.variantId === variantId);
  if (!existing) {
    return [...lines, { variantId, quantity: clampQuantity(quantity) }];
  }
  return lines.map((line) =>
    line.variantId === variantId
      ? { ...line, quantity: clampQuantity(line.quantity + quantity) }
      : line,
  );
}

export function setLineQuantity(lines: CartLine[], variantId: number, quantity: number): CartLine[] {
  if (quantity <= 0) return removeLine(lines, variantId);
  return lines.map((line) =>
    line.variantId === variantId ? { ...line, quantity: clampQuantity(quantity) } : line,
  );
}

export function removeLine(lines: CartLine[], variantId: number): CartLine[] {
  return lines.filter((line) => line.variantId !== variantId);
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((total, line) => total + line.quantity, 0);
}

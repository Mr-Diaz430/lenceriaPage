import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { orderItems, orders } from "@/db/schema";
import { sanitizeCart, type CartLine } from "@/lib/cart";
import { resolveCartLines, type ResolvedCart } from "@/lib/cart-pricing";

/** Unambiguous alphabet: no 0/O and no 1/I to read over the phone or WhatsApp. */
const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const CODE_LENGTH = 6;
const CODE_ATTEMPTS = 2;
const POSTGRES_UNIQUE_VIOLATION = "23505";

export type NewOrderItem = {
  variantId: number;
  productSlug: string;
  productName: string;
  size: string;
  color: string | null;
  unitPriceCents: number;
  quantity: number;
};

export type NewOrder = {
  code: string;
  customerName: string;
  customerPhone: string;
  notes: string;
  totalCents: number;
  items: NewOrderItem[];
};

export type CreateOrderResult =
  | { ok: true; code: string; totalCents: number }
  | { ok: false; message: string };

/** Short reference shared with the owner over WhatsApp, e.g. `LB-7QK4M2`. */
export function generateOrderCode(random: () => number = Math.random): string {
  let suffix = "";
  for (let index = 0; index < CODE_LENGTH; index += 1) {
    suffix += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)] ?? "";
  }
  return `LB-${suffix}`;
}

export const checkoutSchema = z.object({
  customerName: z
    .string()
    .trim()
    .min(2, "Escribí tu nombre y apellido.")
    .max(120, "El nombre es demasiado largo."),
  customerPhone: z
    .string()
    .trim()
    .regex(/^[0-9+()\s-]{6,32}$/, "Revisá el teléfono: solo números, con o sin el 0 y el 15."),
  notes: z.string().trim().max(500, "El comentario es demasiado largo.").default(""),
});

const createOrderInputSchema = checkoutSchema.extend({ lines: z.unknown() });

type Plan =
  | { ok: true; totalCents: number; items: NewOrderItem[] }
  | { ok: false; message: string };

/**
 * Decides what an order would be, or why it cannot exist, without touching the
 * database. Prices and stock come from the resolved cart, never from the browser.
 */
export function planOrder(cart: ResolvedCart): Plan {
  if (cart.lines.length === 0) {
    return { ok: false, message: "Tu carrito está vacío." };
  }

  const unavailable = cart.lines.filter((line) => !line.available);
  if (unavailable.length > 0) {
    const names = unavailable.map((line) => line.productName).join(", ");
    return {
      ok: false,
      message: `Estos productos ya no están disponibles: ${names}. Quitalos del carrito y volvé a intentar.`,
    };
  }

  const overStock = cart.lines.find((line) => line.quantity > line.maxQuantity);
  if (overStock) {
    return {
      ok: false,
      message: `Solo quedan ${overStock.maxQuantity} de ${overStock.productName} (talle ${overStock.size}). Ajustá la cantidad.`,
    };
  }

  return {
    ok: true,
    totalCents: cart.totalCents,
    items: cart.lines.map((line) => ({
      variantId: line.variantId,
      productSlug: line.productSlug,
      productName: line.productName,
      size: line.size,
      color: line.color,
      unitPriceCents: line.unitPriceCents,
      quantity: line.quantity,
    })),
  };
}

/** Replaces the default database seam in tests. */
export type OrderDeps = {
  resolveCart: (lines: CartLine[]) => Promise<ResolvedCart>;
  saveOrder: (order: NewOrder) => Promise<void>;
  random?: () => number;
};

async function saveOrderToDatabase(order: NewOrder): Promise<void> {
  const db = getDb();

  await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(orders)
      .values({
        code: order.code,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        notes: order.notes,
        totalCents: order.totalCents,
      })
      .returning({ id: orders.id });

    await tx
      .insert(orderItems)
      .values(order.items.map((item) => ({ ...item, orderId: inserted.id })));
  });
}

const defaultDeps: OrderDeps = {
  resolveCart: resolveCartLines,
  saveOrder: saveOrderToDatabase,
};

function isDuplicateCodeError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === POSTGRES_UNIQUE_VIOLATION
  );
}

/**
 * Validates the shopper's input, prices the cart on the server and stores the
 * order. Stock is validated but not decremented: payment happens over WhatsApp
 * and the owner pauses sizes by hand (provisional rule, S6).
 */
export async function createOrder(
  input: unknown,
  deps: OrderDeps = defaultDeps,
): Promise<CreateOrderResult> {
  const parsed = createOrderInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Revisá los datos del pedido.",
    };
  }

  const lines = sanitizeCart(parsed.data.lines);
  const cart = await deps.resolveCart(lines);
  const plan = planOrder(cart);
  if (!plan.ok) return plan;

  const order = {
    customerName: parsed.data.customerName,
    customerPhone: parsed.data.customerPhone,
    notes: parsed.data.notes,
    totalCents: plan.totalCents,
    items: plan.items,
  };

  for (let attempt = 1; attempt <= CODE_ATTEMPTS; attempt += 1) {
    const code = generateOrderCode(deps.random);
    try {
      await deps.saveOrder({ ...order, code });
      return { ok: true, code, totalCents: plan.totalCents };
    } catch (error) {
      const canRetry = isDuplicateCodeError(error) && attempt < CODE_ATTEMPTS;
      if (canRetry) continue;

      console.error("No se pudo guardar el pedido", error);
      return {
        ok: false,
        message: "No pudimos guardar tu pedido. Probá de nuevo en un momento.",
      };
    }
  }

  return {
    ok: false,
    message: "No pudimos guardar tu pedido. Probá de nuevo en un momento.",
  };
}

export type OrderWithItems = {
  code: string;
  customerName: string;
  notes: string;
  totalCents: number;
  status: string;
  createdAt: Date;
  items: NewOrderItem[];
};

/**
 * Order lookup by its short code. Deliberately does not expose the customer phone
 * or address: the code is a reference, not an authorisation.
 */
export async function getOrderByCode(code: string): Promise<OrderWithItems | null> {
  const row = await getDb().query.orders.findFirst({
    where: eq(orders.code, code.trim().toUpperCase()),
    with: { items: true },
  });

  if (!row) return null;

  return {
    code: row.code,
    customerName: row.customerName,
    notes: row.notes,
    totalCents: row.totalCents,
    status: row.status,
    createdAt: row.createdAt,
    items: row.items.map((item) => ({
      variantId: item.variantId ?? 0,
      productSlug: item.productSlug,
      productName: item.productName,
      size: item.size,
      color: item.color,
      unitPriceCents: item.unitPriceCents,
      quantity: item.quantity,
    })),
  };
}

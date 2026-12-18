import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db";
import {
  orders,
  type Order,
  type OrderItem,
  type OrderStatus as SchemaOrderStatus,
} from "@/db/schema";
import { whatsappDigits } from "@/config/site";
import { foldText } from "@/lib/text";

/**
 * The order panel's pure core (T6, S1, S6, L3-f).
 *
 * Everything in this module is client-safe on purpose: the status control in the
 * browser and the list/detail pages share one status model, so the wording and
 * the normal path are written once. The database access is built by
 * `createAdminOrderStore(db)`, which receives the connection as a parameter
 * instead of reaching for `@/db` at import time; the real connection is passed in
 * by the pages and the integration test, and tests can pass a fake.
 *
 * An order is never deleted (L3-f): the module can move a status, never remove a
 * row, and cancelling is only one more state.
 */

/** The four order states, in the order the normal path walks them (S6). */
export const ORDER_STATUSES = ["pending", "paid", "delivered", "cancelled"] as const satisfies
  readonly SchemaOrderStatus[];

/** The row status union, kept structurally identical to the schema enum. */
export type OrderStatus = SchemaOrderStatus;

/** Everyday Spanish the owner reads, never the raw enum value (S1). */
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "Pendiente",
  paid: "Pagado",
  delivered: "Entregado",
  cancelled: "Cancelado",
};

/** The badge tone each state gets, matching `src/components/ui/Badge.tsx`. */
export type OrderStatusTone = "gold" | "rose" | "ink" | "muted";

export const ORDER_STATUS_TONES: Record<OrderStatus, OrderStatusTone> = {
  pending: "gold",
  paid: "ink",
  delivered: "muted",
  cancelled: "rose",
};

/**
 * The only forward step (S6): pendiente -> pagado -> entregado. `cancelled` sits
 * outside the path, and `delivered` is the end of it.
 */
export const ORDER_STATUS_NEXT: Record<OrderStatus, OrderStatus | null> = {
  pending: "paid",
  paid: "delivered",
  delivered: null,
  cancelled: null,
};

/** The normal next state, or `null` when there is nowhere obvious to go. */
export function normalNextOrderStatus(status: OrderStatus): OrderStatus | null {
  return ORDER_STATUS_NEXT[status];
}

/** The big readable action for the normal step, e.g. `"Marcar como Pagado"`. */
export function nextStatusActionLabel(status: OrderStatus): string | null {
  const next = ORDER_STATUS_NEXT[status];
  return next ? `Marcar como ${ORDER_STATUS_LABELS[next]}` : null;
}

/**
 * Any state can be moved to any other (S6). A move is a correction when it is
 * not the single normal step; keeping the same state is not a change at all.
 */
export function isStatusCorrection(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return false;
  return ORDER_STATUS_NEXT[from] !== to;
}

/* -------------------------------------------------------------------------- */
/* Dates and inbox                                                             */
/* -------------------------------------------------------------------------- */

const AR_DATE_TIME = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/**
 * `12/03/2025 14:30`, always in Argentina time (UTC-3) no matter where the
 * server runs. Built from parts instead of the locale string so the format the
 * owner sees does not shift between ICU versions.
 */
export function formatOrderDateTime(date: Date): string {
  const parts = AR_DATE_TIME.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((item) => item.type === type)?.value ?? "";

  return `${part("day")}/${part("month")}/${part("year")} ${part("hour")}:${part("minute")}`;
}

export type AdminOrderFilters = {
  status?: OrderStatus;
  search?: string;
};

type SearchableOrder = {
  id: number;
  code: string;
  customerName: string;
  customerPhone: string;
  status: OrderStatus;
  createdAt: Date;
};

/**
 * The inbox rule (S1): newest first, filtered by state and searched over the
 * order code, the customer name and the phone. Accents and case are ignored, and
 * the phone also matches its bare digits so `"8682"` finds `"381 472 8682"`.
 */
export function filterAndSortOrders<T extends SearchableOrder>(
  orders: readonly T[],
  filters: AdminOrderFilters = {},
): T[] {
  const needle = foldText(filters.search ?? "").trim();
  const needleDigits = needle.replace(/\D/g, "");

  return orders
    .filter((order) => {
      if (filters.status && order.status !== filters.status) return false;
      if (!needle) return true;

      return (
        foldText(order.code).includes(needle) ||
        foldText(order.customerName).includes(needle) ||
        foldText(order.customerPhone).includes(needle) ||
        (needleDigits.length > 0 && order.customerPhone.replace(/\D/g, "").includes(needleDigits))
      );
    })
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id);
}

/* -------------------------------------------------------------------------- */
/* Order shapes                                                                */
/* -------------------------------------------------------------------------- */

export type AdminOrderItem = {
  id: number;
  productName: string;
  size: string;
  color: string | null;
  unitPriceCents: number;
  quantity: number;
};

export type AdminOrderListItem = {
  id: number;
  code: string;
  customerName: string;
  customerPhone: string;
  totalCents: number;
  status: OrderStatus;
  createdAt: Date;
};

export type AdminOrderDetail = AdminOrderListItem & {
  notes: string;
  items: AdminOrderItem[];
};

/** One line's total, from the snapshot price, never from the product today. */
export function lineTotalCents(item: Pick<AdminOrderItem, "unitPriceCents" | "quantity">): number {
  return item.unitPriceCents * item.quantity;
}

/* -------------------------------------------------------------------------- */
/* WhatsApp reply                                                              */
/* -------------------------------------------------------------------------- */

/** Short message the owner sends, so confirming or replying is one tap (T6). */
export function buildOrderReplyMessage(input: { code: string; customerName: string }): string {
  const firstName = input.customerName.trim().split(/\s+/)[0] || input.customerName;
  return `¡Hola ${firstName}! Te escribo por tu pedido ${input.code}.`;
}

/**
 * Opens WhatsApp with the *customer's* number and a prefilled message. The
 * storefront helper points at the shop's own number, which is not who the owner
 * is replying to here.
 */
export function customerWhatsappUrl(phone: string, message?: string): string {
  const base = `https://wa.me/${whatsappDigits(phone)}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

/* -------------------------------------------------------------------------- */
/* Validation                                                                  */
/* -------------------------------------------------------------------------- */

const orderStatusPayloadSchema = z.object({
  code: z
    .string({ error: "No encontramos ese pedido." })
    .trim()
    .min(1, "No encontramos ese pedido.")
    .max(12, "No encontramos ese pedido."),
  status: z.enum(ORDER_STATUSES, { error: "Elegí un estado válido." }),
});

export type OrderStatusPayloadRaw = {
  code?: unknown;
  status?: unknown;
};

export type OrderStatusPayload = {
  code: string;
  status: OrderStatus;
};

/** Validates an untrusted status change and normalizes the order code. */
export function validateOrderStatusPayload(
  raw: OrderStatusPayloadRaw,
): { ok: true; value: OrderStatusPayload } | { ok: false; message: string } {
  const parsed = orderStatusPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Revisá los datos." };
  }

  return {
    ok: true,
    value: {
      code: normalizeOrderCode(parsed.data.code),
      status: parsed.data.status,
    },
  };
}

/** Order codes are stored and compared upper-case; a hand-typed code may not be. */
export function normalizeOrderCode(code: string): string {
  return code.trim().toUpperCase();
}

/* -------------------------------------------------------------------------- */
/* Database seam                                                               */
/* -------------------------------------------------------------------------- */

export type UpdateOrderStatusResult = { ok: true } | { ok: false; message: string };

export type AdminOrderStore = {
  list(filters?: AdminOrderFilters): Promise<AdminOrderListItem[]>;
  detailByCode(code: string): Promise<AdminOrderDetail | null>;
  updateStatus(code: string, status: OrderStatus): Promise<UpdateOrderStatusResult>;
};

function toListItem(row: Order): AdminOrderListItem {
  return {
    id: row.id,
    code: row.code,
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    totalCents: row.totalCents,
    status: row.status,
    createdAt: row.createdAt,
  };
}

function toAdminItem(row: OrderItem): AdminOrderItem {
  return {
    id: row.id,
    productName: row.productName,
    size: row.size,
    color: row.color,
    unitPriceCents: row.unitPriceCents,
    quantity: row.quantity,
  };
}

/**
 * Builds the read/write operations the panel uses, on the database it is given.
 * Pages and server actions pass `getDb()`; tests pass the development database.
 */
export function createAdminOrderStore(db: Database): AdminOrderStore {
  return {
    async list(filters = {}) {
      const rows = await db.query.orders.findMany({
        orderBy: [desc(orders.createdAt), desc(orders.id)],
      });
      return filterAndSortOrders(rows.map(toListItem), filters);
    },

    async detailByCode(code) {
      const row = await db.query.orders.findFirst({
        where: eq(orders.code, normalizeOrderCode(code)),
        with: { items: true },
      });
      if (!row) return null;

      return {
        ...toListItem(row),
        notes: row.notes,
        items: [...row.items].sort((a, b) => a.id - b.id).map(toAdminItem),
      };
    },

    async updateStatus(code, status) {
      // Scoped by the order code, so one status change can never rewrite another
      // row; setting the current status again is a no-op that still succeeds.
      const updated = await db
        .update(orders)
        .set({ status })
        .where(eq(orders.code, normalizeOrderCode(code)))
        .returning({ id: orders.id });

      if (updated.length === 0) return { ok: false, message: "No encontramos ese pedido." };
      return { ok: true };
    },
  };
}

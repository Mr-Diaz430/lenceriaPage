import { and, gte, inArray, lt } from "drizzle-orm";
import type { Database } from "@/db";
import { orders, type OrderStatus } from "@/db/schema";

/**
 * The stats panel's pure core (T7, S7).
 *
 * Everything here is client-safe on purpose: the two rules the owner sees — the
 * current month in Buenos Aires and what counts as a sale — are plain functions
 * that the screen and the database read share, so the panel can never show one
 * thing and query another. The database access is built by
 * `createAdminStatsStore(db)`, which receives the connection as a parameter
 * instead of reaching for `@/db` at import time; the page and the integration
 * test pass the real connection, and unit tests pass plain objects.
 *
 * Money stays in integer cents from end to end; only the screen formats it.
 */

/** The calendar the owner lives by, whatever timezone the server runs in. */
export const AR_TIME_ZONE = "America/Argentina/Buenos_Aires";

/** Argentina has had no daylight saving since 2009, so the offset never moves. */
const AR_UTC_OFFSET = "-03:00";

/** The month names as Spanish writes them; the label below reads them in order. */
export const AR_MONTH_NAMES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

/** A half-open month: `start` included, `end` excluded, both UTC instants. */
export type MonthWindow = {
  start: Date;
  end: Date;
  year: number;
  /** 0 = enero, 11 = diciembre. */
  monthIndex: number;
  /** `marzo de 2025`, the way the owner says it. */
  label: string;
};

const AR_CALENDAR = new Intl.DateTimeFormat("en-CA", {
  timeZone: AR_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The Argentine year and month an instant falls on, never the UTC ones. */
function argentinaYearAndMonth(date: Date): { year: number; monthIndex: number } {
  const parts = AR_CALENDAR.formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");

  return { year: read("year"), monthIndex: read("month") - 1 };
}

/** `marzo de 2025`, built from a fixed list instead of a locale string. */
export function monthLabel(year: number, monthIndex: number): string {
  return `${AR_MONTH_NAMES[monthIndex]} de ${year}`;
}

/** Midnight in Buenos Aires on the first day of that month, as a UTC instant. */
function monthStart(year: number, monthIndex: number): Date {
  const month = String(monthIndex + 1).padStart(2, "0");
  return new Date(`${year}-${month}-01T00:00:00${AR_UTC_OFFSET}`);
}

/**
 * The month the owner is living right now (S7): midnight-to-midnight in Buenos
 * Aires, so a sale at 23:30 on the 31st stays in its own month even though UTC
 * has already moved to the next one.
 */
export function currentMonthWindow(now: Date = new Date()): MonthWindow {
  const { year, monthIndex } = argentinaYearAndMonth(now);
  const nextMonthIndex = (monthIndex + 1) % 12;
  const nextYear = monthIndex === 11 ? year + 1 : year;

  return {
    start: monthStart(year, monthIndex),
    end: monthStart(nextYear, nextMonthIndex),
    year,
    monthIndex,
    label: monthLabel(year, monthIndex),
  };
}

/** True while `date` falls inside `[window.start, window.end)`. */
export function isInsideMonthWindow(date: Date, window: MonthWindow): boolean {
  const time = date.getTime();
  if (Number.isNaN(time)) return false;

  return time >= window.start.getTime() && time < window.end.getTime();
}

/* -------------------------------------------------------------------------- */
/* What counts as a sale                                                       */
/* -------------------------------------------------------------------------- */

/** Only these two states are money in the till (S7). */
export const COUNTABLE_ORDER_STATUSES = ["paid", "delivered"] as const satisfies
  readonly OrderStatus[];

/** `pending` and `cancelled` never sum, no matter when they were created. */
export function isCountableOrderStatus(status: OrderStatus): boolean {
  return (COUNTABLE_ORDER_STATUSES as readonly OrderStatus[]).includes(status);
}

/** How many products the "más vendidos" list shows (S7). */
export const BEST_SELLERS_LIMIT = 5;

export type StatsOrderItem = {
  productSlug: string;
  productName: string;
  unitPriceCents: number;
  quantity: number;
};

/** The order shape the rules need; the store maps database rows onto it. */
export type StatsOrder = {
  id: number;
  status: OrderStatus;
  totalCents: number;
  createdAt: Date;
  items: readonly StatsOrderItem[];
};

export type BestSeller = {
  /** 1 for the most sold product. */
  position: number;
  productSlug: string;
  productName: string;
  units: number;
  revenueCents: number;
};

/**
 * The orders that count, oldest first so the last name seen for a product is
 * the one from its most recent order. Ties on the instant fall back to the id,
 * which makes the order stable instead of depending on how the rows arrived.
 */
function countableOrdersInWindow(
  orders: readonly StatsOrder[],
  window: MonthWindow,
): StatsOrder[] {
  return orders
    .filter(
      (order) =>
        isCountableOrderStatus(order.status) && isInsideMonthWindow(order.createdAt, window),
    )
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id);
}

/** Total sold this month, in integer cents (S7). */
export function sumMonthRevenueCents(orders: readonly StatsOrder[], window: MonthWindow): number {
  return countableOrdersInWindow(orders, window).reduce(
    (total, order) => total + order.totalCents,
    0,
  );
}

/** One line's revenue, from the snapshot price, never from the product today. */
function itemRevenueCents(item: StatsOrderItem): number {
  return item.unitPriceCents * item.quantity;
}

/**
 * Products ranked by units sold this month, most sold first, at most
 * `BEST_SELLERS_LIMIT` of them (S7). A tie in units is broken by product name so
 * the list never reshuffles on its own; if a product was renamed between orders,
 * the name shown is the one from its most recent countable order.
 */
export function rankBestSellers(
  orders: readonly StatsOrder[],
  window: MonthWindow,
): BestSeller[] {
  const groups = new Map<string, Omit<BestSeller, "position">>();

  for (const order of countableOrdersInWindow(orders, window)) {
    for (const item of order.items) {
      const group = groups.get(item.productSlug) ?? {
        productSlug: item.productSlug,
        productName: item.productName,
        units: 0,
        revenueCents: 0,
      };

      group.productName = item.productName;
      group.units += item.quantity;
      group.revenueCents += itemRevenueCents(item);
      groups.set(item.productSlug, group);
    }
  }

  return [...groups.values()]
    .sort(
      (a, b) =>
        b.units - a.units ||
        a.productName.localeCompare(b.productName, "es") ||
        a.productSlug.localeCompare(b.productSlug, "es"),
    )
    .slice(0, BEST_SELLERS_LIMIT)
    .map((group, index) => ({ position: index + 1, ...group }));
}

/* -------------------------------------------------------------------------- */
/* Database seam                                                               */
/* -------------------------------------------------------------------------- */

export type AdminStats = {
  window: MonthWindow;
  revenueCents: number;
  bestSellers: BestSeller[];
};

export type AdminStatsStore = {
  monthStats(now?: Date): Promise<AdminStats>;
};

/**
 * Builds the read the panel uses, on the database it is given. The query narrows
 * to the countable orders of the window so the panel never loads the whole
 * history; the rules above stay the single owner of what counts.
 */
export function createAdminStatsStore(db: Database): AdminStatsStore {
  return {
    async monthStats(now = new Date()) {
      const window = currentMonthWindow(now);

      const rows = await db.query.orders.findMany({
        where: and(
          inArray(orders.status, [...COUNTABLE_ORDER_STATUSES]),
          gte(orders.createdAt, window.start),
          lt(orders.createdAt, window.end),
        ),
        with: { items: true },
      });

      const monthOrders: StatsOrder[] = rows.map((row) => ({
        id: row.id,
        status: row.status,
        totalCents: row.totalCents,
        createdAt: row.createdAt,
        items: row.items.map((item) => ({
          productSlug: item.productSlug,
          productName: item.productName,
          unitPriceCents: item.unitPriceCents,
          quantity: item.quantity,
        })),
      }));

      return {
        window,
        revenueCents: sumMonthRevenueCents(monthOrders, window),
        bestSellers: rankBestSellers(monthOrders, window),
      };
    },
  };
}

import { and, count, eq, gt } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, databaseUrl, getDb, type Database } from "@/db";
import { orderItems, orders, products, variants } from "@/db/schema";
import * as schema from "@/db/schema";
import { resolveCartLines } from "@/lib/cart-pricing";
import { createOrder, type NewOrder } from "@/lib/orders";

/**
 * Integration checks against the development database: they prove the acceptance
 * criteria of Stage 1 (an order really lands in the database with the server
 * price) instead of only the pure planning step.
 *
 * The development database is shared with the other integration files, so every
 * test runs on its own private connection inside one REPEATABLE READ transaction
 * that is always rolled back: the fixed snapshot keeps a global `orders` count
 * stable even while a sibling file commits an order, and the rollback keeps this
 * file's rows invisible to every other file.
 */
async function canReachDatabase(): Promise<boolean> {
  try {
    const client = await import("postgres").then((module) =>
      module.default(databaseUrl(), { max: 1, prepare: false, connect_timeout: 5 }),
    );
    await client`select 1`;
    await client.end({ timeout: 5 });
    return true;
  } catch {
    return false;
  }
}

const databaseReady = await canReachDatabase();

/** Thrown to roll the test transaction back; never escapes `rolledBack`. */
const ROLLBACK = Symbol("rollback");

/**
 * Runs `fn` on a private connection inside a transaction that is always rolled
 * back, at REPEATABLE READ so a row count taken inside does not move when another
 * file commits. Everything inside `fn` must use the handle it receives: the pool
 * holds its single connection while the transaction is open.
 */
async function rolledBack<T>(fn: (db: Database) => Promise<T>): Promise<T> {
  const client = postgres(databaseUrl(), { max: 1, prepare: false, connect_timeout: 5 });
  const db = drizzle(client, { schema });
  let result!: T;
  try {
    await db.transaction(
      async (tx) => {
        result = await fn(tx as unknown as Database);
        throw ROLLBACK;
      },
      { isolationLevel: "repeatable read" },
    );
  } catch (error) {
    if (error !== ROLLBACK) throw error;
  } finally {
    await client.end({ timeout: 5 });
  }
  return result;
}

/**
 * Writes the order through the test transaction, mirroring `saveOrderToDatabase`.
 * It cannot call the production saver: that takes the pooled `getDb()`
 * connection the transaction already holds. The nested transaction keeps
 * Drizzle's savepoint behaviour for a duplicate code.
 */
async function saveOrderInTransaction(db: Database, order: NewOrder): Promise<void> {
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

async function firstBuyableVariant() {
  const [row] = await getDb()
    .select({ id: variants.id, stock: variants.stock, priceCents: products.priceCents })
    .from(variants)
    .innerJoin(products, eq(variants.productId, products.id))
    .where(and(eq(variants.isActive, true), gt(variants.stock, 0), eq(products.status, "active")))
    .limit(1);
  return row ?? null;
}

async function ordersCount(db: Database): Promise<number> {
  const [row] = await db.select({ total: count() }).from(orders);
  return row?.total ?? 0;
}

/** The transaction-bound deps the production seam would resolve by itself. */
function orderDeps(db: Database) {
  return {
    resolveCart: (lines: Parameters<typeof resolveCartLines>[0]) => resolveCartLines(lines),
    saveOrder: (order: NewOrder) => saveOrderInTransaction(db, order),
  };
}

afterAll(async () => {
  await closeDb();
});

describe.skipIf(!databaseReady)("orders against the database", () => {
  it("stores the order with the price taken from the database", async () => {
    await rolledBack(async (db) => {
      const variant = await firstBuyableVariant();
      expect(variant, "the development seed must provide a buyable variant").not.toBeNull();
      if (!variant) return;

      const result = await createOrder(
        {
          customerName: "Prueba Integración",
          customerPhone: "381 472 8682",
          notes: "pedido de prueba automática",
          lines: [{ variantId: variant.id, quantity: 2 }],
        },
        orderDeps(db),
      );

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      const saved = await db.query.orders.findFirst({
        where: eq(orders.code, result.code),
        with: { items: true },
      });

      expect(saved?.totalCents).toBe(variant.priceCents * 2);
      expect(saved?.status).toBe("pending");
      expect(saved?.items).toHaveLength(1);
      expect(saved?.items[0]?.quantity).toBe(2);
      expect(saved?.items[0]?.unitPriceCents).toBe(variant.priceCents);
    });
  });

  it("keeps the variant stock untouched after an order", async () => {
    await rolledBack(async (db) => {
      const variant = await firstBuyableVariant();
      expect(variant, "the development seed must provide a buyable variant").not.toBeNull();
      if (!variant) return;

      const result = await createOrder(
        {
          customerName: "Prueba Integración",
          customerPhone: "381 472 8682",
          notes: "pedido de prueba automática",
          lines: [{ variantId: variant.id, quantity: 1 }],
        },
        orderDeps(db),
      );

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      const [after] = await db
        .select({ stock: variants.stock })
        .from(variants)
        .where(eq(variants.id, variant.id));

      expect(after?.stock).toBe(variant.stock);
    });
  });

  it("writes nothing when the requested stock does not exist", async () => {
    await rolledBack(async (db) => {
      const variant = await firstBuyableVariant();
      if (!variant) return;

      // The rejected write and both counts share this transaction, so the count
      // can only move if the rejection itself wrote something.
      const before = await ordersCount(db);
      const result = await createOrder(
        {
          customerName: "Prueba Integración",
          customerPhone: "3814728682",
          notes: "",
          lines: [{ variantId: variant.id, quantity: 99 }],
        },
        orderDeps(db),
      );

      expect(result.ok).toBe(false);
      expect(await ordersCount(db)).toBe(before);
    });
  });

  it("ignores prices a browser could try to send", async () => {
    await rolledBack(async (db) => {
      const variant = await firstBuyableVariant();
      if (!variant) return;

      const result = await createOrder(
        {
          customerName: "Prueba Integración",
          customerPhone: "3814728682",
          notes: "",
          lines: [{ variantId: variant.id, quantity: 1, unitPriceCents: 1, priceCents: 1 }],
        },
        orderDeps(db),
      );

      expect(result).toMatchObject({ ok: true, totalCents: variant.priceCents });
    });
  });
});

import { and, count, eq, gt, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, databaseUrl, getDb } from "@/db";
import { orderItems, orders, products, variants } from "@/db/schema";
import { createOrder } from "@/lib/orders";

/**
 * Integration checks against the development database: they prove the acceptance
 * criteria of Stage 1 (an order really lands in the database with the server
 * price) instead of only the pure planning step.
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
const createdCodes: string[] = [];

async function firstBuyableVariant() {
  const [row] = await getDb()
    .select({ id: variants.id, stock: variants.stock, priceCents: products.priceCents })
    .from(variants)
    .innerJoin(products, eq(variants.productId, products.id))
    .where(and(eq(variants.isActive, true), gt(variants.stock, 0), eq(products.status, "active")))
    .limit(1);
  return row ?? null;
}

async function ordersCount(): Promise<number> {
  const [row] = await getDb().select({ total: count() }).from(orders);
  return row?.total ?? 0;
}

afterAll(async () => {
  if (createdCodes.length > 0) {
    const saved = await getDb()
      .select({ id: orders.id })
      .from(orders)
      .where(inArray(orders.code, createdCodes));
    const ids = saved.map((row) => row.id);
    if (ids.length > 0) {
      await getDb().delete(orderItems).where(inArray(orderItems.orderId, ids));
      await getDb().delete(orders).where(inArray(orders.id, ids));
    }
  }
  await closeDb();
});

describe.skipIf(!databaseReady)("orders against the database", () => {
  it("stores the order with the price taken from the database", async () => {
    const variant = await firstBuyableVariant();
    expect(variant, "the development seed must provide a buyable variant").not.toBeNull();
    if (!variant) return;

    const result = await createOrder({
      customerName: "Prueba Integración",
      customerPhone: "381 472 8682",
      notes: "pedido de prueba automática",
      lines: [{ variantId: variant.id, quantity: 2 }],
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    createdCodes.push(result.code);

    const saved = await getDb().query.orders.findFirst({
      where: eq(orders.code, result.code),
      with: { items: true },
    });

    expect(saved?.totalCents).toBe(variant.priceCents * 2);
    expect(saved?.status).toBe("pending");
    expect(saved?.items).toHaveLength(1);
    expect(saved?.items[0]?.quantity).toBe(2);
    expect(saved?.items[0]?.unitPriceCents).toBe(variant.priceCents);
  });

  it("keeps the variant stock untouched after an order", async () => {
    const variant = await firstBuyableVariant();
    expect(variant, "the development seed must provide a buyable variant").not.toBeNull();
    if (!variant) return;

    const result = await createOrder({
      customerName: "Prueba Integración",
      customerPhone: "381 472 8682",
      notes: "pedido de prueba automática",
      lines: [{ variantId: variant.id, quantity: 1 }],
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    createdCodes.push(result.code);

    const [after] = await getDb()
      .select({ stock: variants.stock })
      .from(variants)
      .where(eq(variants.id, variant.id));

    expect(after?.stock).toBe(variant.stock);
  });

  it("writes nothing when the requested stock does not exist", async () => {
    const variant = await firstBuyableVariant();
    if (!variant) return;

    const before = await ordersCount();
    const result = await createOrder({
      customerName: "Prueba Integración",
      customerPhone: "3814728682",
      notes: "",
      lines: [{ variantId: variant.id, quantity: 99 }],
    });

    expect(result.ok).toBe(false);
    expect(await ordersCount()).toBe(before);
  });

  it("ignores prices a browser could try to send", async () => {
    const variant = await firstBuyableVariant();
    if (!variant) return;

    const result = await createOrder({
      customerName: "Prueba Integración",
      customerPhone: "3814728682",
      notes: "",
      lines: [{ variantId: variant.id, quantity: 1, unitPriceCents: 1, priceCents: 1 }],
    });

    expect(result).toMatchObject({ ok: true, totalCents: variant.priceCents });
    if (result.ok) createdCodes.push(result.code);
  });
});

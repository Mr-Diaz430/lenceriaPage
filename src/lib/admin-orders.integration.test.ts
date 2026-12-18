import { inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, databaseUrl, getDb } from "@/db";
import { orderItems, orders } from "@/db/schema";
import {
  createAdminOrderStore,
  validateOrderStatusPayload,
  type AdminOrderStore,
} from "@/lib/admin-orders";

/**
 * Integration checks against the development database (T6, S6, L3-f): they prove
 * the order panel really reads and moves a stored order through the four states,
 * including a correction, an idempotent repeat and a rejected unknown status.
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
const createdOrderIds: number[] = [];

function uniqueCode(): string {
  const suffix = Math.floor(Math.random() * 1_000_000)
    .toString()
    .padStart(6, "0");
  return `LBT${suffix}`;
}

/** Creates one order with two items and returns the store plus its code. */
async function createOrderWithItems(code: string): Promise<AdminOrderStore> {
  const [order] = await getDb()
    .insert(orders)
    .values({
      code,
      customerName: "María López",
      customerPhone: "381 472 8682",
      notes: "Entregar por la tarde.",
      totalCents: 3_750_000,
      status: "pending",
    })
    .returning({ id: orders.id });
  createdOrderIds.push(order.id);

  await getDb()
    .insert(orderItems)
    .values([
      {
        orderId: order.id,
        productSlug: "corpino-rosa",
        productName: "Corpiño Rosa",
        size: "M",
        color: "Rosa",
        unitPriceCents: 1_250_000,
        quantity: 2,
      },
      {
        orderId: order.id,
        productSlug: "bombacha-rosa",
        productName: "Bombacha Rosa",
        size: "S",
        color: null,
        unitPriceCents: 1_250_000,
        quantity: 1,
      },
    ]);

  return createAdminOrderStore(getDb());
}

afterAll(async () => {
  if (createdOrderIds.length > 0) {
    await getDb().delete(orderItems).where(inArray(orderItems.orderId, createdOrderIds));
    await getDb().delete(orders).where(inArray(orders.id, createdOrderIds));
  }
  await closeDb();
});

describe.skipIf(!databaseReady)("admin orders against the database", () => {
  it("reads the order with its item snapshot and customer data", async () => {
    const code = uniqueCode();
    const store = await createOrderWithItems(code);

    const detail = await store.detailByCode(code);
    expect(detail).not.toBeNull();
    if (!detail) return;

    expect(detail.status).toBe("pending");
    expect(detail.customerName).toBe("María López");
    expect(detail.customerPhone).toBe("381 472 8682");
    expect(detail.notes).toBe("Entregar por la tarde.");
    expect(detail.totalCents).toBe(3_750_000);
    expect(detail.items.map((item) => item.productName)).toEqual([
      "Corpiño Rosa",
      "Bombacha Rosa",
    ]);
    expect(detail.items[0]).toMatchObject({
      size: "M",
      color: "Rosa",
      quantity: 2,
      unitPriceCents: 1_250_000,
    });
    expect(detail.items[1]?.color).toBeNull();
  });

  it("walks pending -> paid -> delivered, corrects back to paid and cancels", async () => {
    const code = uniqueCode();
    const store = await createOrderWithItems(code);

    for (const status of ["paid", "delivered", "paid", "cancelled"] as const) {
      const result = await store.updateStatus(code, status);
      expect(result.ok).toBe(true);
      expect((await store.detailByCode(code))?.status).toBe(status);
    }
  });

  it("is idempotent when the same status is set twice", async () => {
    const code = uniqueCode();
    const store = await createOrderWithItems(code);

    expect((await store.updateStatus(code, "paid")).ok).toBe(true);
    expect((await store.updateStatus(code, "paid")).ok).toBe(true);
    expect((await store.detailByCode(code))?.status).toBe("paid");
  });

  it("rejects an unknown status without changing the row", async () => {
    const code = uniqueCode();
    const store = await createOrderWithItems(code);
    await store.updateStatus(code, "paid");

    const rejected = validateOrderStatusPayload({ code, status: "shipped" });
    expect(rejected.ok).toBe(false);

    expect((await store.detailByCode(code))?.status).toBe("paid");
  });

  it("rejects an unknown order code without touching any row", async () => {
    const code = uniqueCode();
    const store = await createOrderWithItems(code);
    await store.updateStatus(code, "paid");

    const missing = await store.updateStatus("LB-NOEXISTE", "delivered");
    expect(missing.ok).toBe(false);

    expect((await store.detailByCode(code))?.status).toBe("paid");
  });

  it("lists the inbox filtered and searched, scoped to the order we created", async () => {
    const code = uniqueCode();
    const store = await createOrderWithItems(code);

    const byCode = await store.list({ search: code });
    expect(byCode.map((order) => order.code)).toEqual([code]);
    expect(byCode[0]?.customerPhone).toBe("381 472 8682");

    const byName = await store.list({ status: "pending", search: "maria lopez" });
    expect(byName.map((order) => order.code)).toContain(code);
    expect(byName.every((order) => order.status === "pending")).toBe(true);

    const noMatch = await store.list({ search: `${code}-nada` });
    expect(noMatch).toEqual([]);
  });
});

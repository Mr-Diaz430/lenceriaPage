import { inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, databaseUrl, getDb } from "@/db";
import { orderItems, orders, type OrderStatus } from "@/db/schema";
import { createAdminStatsStore, currentMonthWindow } from "@/lib/admin-stats";

/**
 * Integration checks against the development database (T7, S7): they prove the
 * real query counts only paid and delivered orders of the current Argentine
 * month, and that a product's units are the ones really stored.
 *
 * The month total is global, so this test never asserts a global count: it
 * asserts the rows it created and, at most, that the total includes them.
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
/** Keeps this run's product slugs apart from any other row in the database. */
const run = Math.floor(Math.random() * 1_000_000);

const DAY_MS = 24 * 60 * 60 * 1000;

function uniqueCode(prefix: string): string {
  const suffix = Math.floor(Math.random() * 1_000_000)
    .toString()
    .padStart(6, "0");
  return `${prefix}${suffix}`;
}

type SeedItem = {
  productSlug: string;
  productName: string;
  unitPriceCents: number;
  quantity: number;
};

async function seedOrder(input: {
  code: string;
  status: OrderStatus;
  createdAt: Date;
  totalCents: number;
  items: SeedItem[];
}): Promise<void> {
  const [order] = await getDb()
    .insert(orders)
    .values({
      code: input.code,
      customerName: "Prueba Estadísticas",
      customerPhone: "381 000 0000",
      totalCents: input.totalCents,
      status: input.status,
      createdAt: input.createdAt,
    })
    .returning({ id: orders.id });
  createdOrderIds.push(order.id);

  await getDb()
    .insert(orderItems)
    .values(
      input.items.map((item) => ({
        orderId: order.id,
        productSlug: item.productSlug,
        productName: item.productName,
        size: "M",
        color: null,
        unitPriceCents: item.unitPriceCents,
        quantity: item.quantity,
      })),
    );
}

afterAll(async () => {
  if (createdOrderIds.length > 0) {
    await getDb().delete(orderItems).where(inArray(orderItems.orderId, createdOrderIds));
    await getDb().delete(orders).where(inArray(orders.id, createdOrderIds));
  }
  await closeDb();
});

describe.skipIf(!databaseReady)("admin stats against the database", () => {
  it("counts only the paid and delivered orders of the current month", async () => {
    const window = currentMonthWindow();
    const now = new Date();
    const previousMonth = new Date(window.start.getTime() - DAY_MS);

    const paidSlug = `test-estadisticas-pagado-${run}`;
    const deliveredSlug = `test-estadisticas-entregado-${run}`;
    const pendingSlug = `test-estadisticas-pendiente-${run}`;
    const cancelledSlug = `test-estadisticas-cancelado-${run}`;
    const previousMonthSlug = `test-estadisticas-mes-anterior-${run}`;

    // Pagado: 30 unidades a $10,00.
    await seedOrder({
      code: uniqueCode("LBP"),
      status: "paid",
      createdAt: now,
      totalCents: 30_000,
      items: [
        { productSlug: paidSlug, productName: "Producto pagado", unitPriceCents: 1_000, quantity: 30 },
      ],
    });

    // Entregado: 20 unidades a $20,00.
    await seedOrder({
      code: uniqueCode("LBD"),
      status: "delivered",
      createdAt: now,
      totalCents: 40_000,
      items: [
        {
          productSlug: deliveredSlug,
          productName: "Producto entregado",
          unitPriceCents: 2_000,
          quantity: 20,
        },
      ],
    });

    // Pendiente: el mismo producto pagado con 100 unidades más, que no deben sumar.
    await seedOrder({
      code: uniqueCode("LBX"),
      status: "pending",
      createdAt: now,
      totalCents: 110_000,
      items: [
        { productSlug: paidSlug, productName: "Producto pagado", unitPriceCents: 1_000, quantity: 100 },
        {
          productSlug: pendingSlug,
          productName: "Producto pendiente",
          unitPriceCents: 1_000,
          quantity: 10,
        },
      ],
    });

    // Cancelado: no cuenta.
    await seedOrder({
      code: uniqueCode("LBC"),
      status: "cancelled",
      createdAt: now,
      totalCents: 50_000,
      items: [
        {
          productSlug: cancelledSlug,
          productName: "Producto cancelado",
          unitPriceCents: 1_000,
          quantity: 50,
        },
      ],
    });

    // Pagado pero del mes pasado: no cuenta.
    await seedOrder({
      code: uniqueCode("LBV"),
      status: "paid",
      createdAt: previousMonth,
      totalCents: 21_000,
      items: [
        {
          productSlug: previousMonthSlug,
          productName: "Producto mes anterior",
          unitPriceCents: 3_000,
          quantity: 7,
        },
      ],
    });

    // Entregado del mes pasado con el mismo producto entregado de este mes: tampoco suma.
    await seedOrder({
      code: uniqueCode("LBW"),
      status: "delivered",
      createdAt: previousMonth,
      totalCents: 8_000,
      items: [
        {
          productSlug: deliveredSlug,
          productName: "Producto entregado",
          unitPriceCents: 2_000,
          quantity: 4,
        },
      ],
    });

    const stats = await createAdminStatsStore(getDb()).monthStats(now);
    const bySlug = new Map(stats.bestSellers.map((row) => [row.productSlug, row]));

    expect(stats.window.label).toBe(window.label);
    expect(bySlug.get(paidSlug)).toMatchObject({ units: 30, revenueCents: 30_000 });
    expect(bySlug.get(deliveredSlug)).toMatchObject({ units: 20, revenueCents: 40_000 });
    expect(bySlug.has(pendingSlug)).toBe(false);
    expect(bySlug.has(cancelledSlug)).toBe(false);
    expect(bySlug.has(previousMonthSlug)).toBe(false);

    // El total del mes es global: solo comprobamos que incluya lo nuestro.
    expect(stats.revenueCents).toBeGreaterThanOrEqual(70_000);
  });
});

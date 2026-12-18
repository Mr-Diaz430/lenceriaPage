import { describe, expect, it } from "vitest";
import {
  AR_MONTH_NAMES,
  BEST_SELLERS_LIMIT,
  COUNTABLE_ORDER_STATUSES,
  currentMonthWindow,
  isCountableOrderStatus,
  isInsideMonthWindow,
  monthLabel,
  rankBestSellers,
  sumMonthRevenueCents,
  type StatsOrder,
  type StatsOrderItem,
} from "./admin-stats";

/**
 * The stats rules (T7, S7): the month as the owner lives it in Argentina, the
 * money that counts and the best-seller ranking. Every expectation here is a
 * plain rule, so the panel can never disagree with the store about them.
 */

/** A fixed "now" in the middle of a month, so the window is predictable. */
const NOW = new Date("2025-06-10T12:00:00Z");
const WINDOW = currentMonthWindow(NOW);

function order(overrides: Partial<StatsOrder> & { id: number }): StatsOrder {
  return {
    status: "paid",
    totalCents: 0,
    createdAt: NOW,
    items: [],
    ...overrides,
  };
}

function item(overrides: Partial<StatsOrderItem> & { productSlug: string }): StatsOrderItem {
  return {
    productName: overrides.productSlug,
    unitPriceCents: 1_000,
    quantity: 1,
    ...overrides,
  };
}

describe("currentMonthWindow", () => {
  it("uses the Argentine calendar at the end of the month, not UTC", () => {
    // 2025-03-31 23:30 en Buenos Aires: en UTC ya es 2025-04-01.
    const lateNight = new Date("2025-04-01T02:30:00Z");
    const window = currentMonthWindow(lateNight);

    expect(window.label).toBe("marzo de 2025");
    expect(window.year).toBe(2025);
    expect(window.monthIndex).toBe(2);
    expect(window.start.toISOString()).toBe("2025-03-01T03:00:00.000Z");
    expect(window.end.toISOString()).toBe("2025-04-01T03:00:00.000Z");
    expect(isInsideMonthWindow(lateNight, window)).toBe(true);
  });

  it("keeps an instant that is still last month in Argentina out of this month", () => {
    // 2025-02-28 22:00 en Buenos Aires: en UTC ya es 2025-03-01.
    const earlyUtc = new Date("2025-03-01T01:00:00Z");
    const window = currentMonthWindow(earlyUtc);

    expect(window.label).toBe("febrero de 2025");
    expect(window.start.toISOString()).toBe("2025-02-01T03:00:00.000Z");
    expect(window.end.toISOString()).toBe("2025-03-01T03:00:00.000Z");
    expect(isInsideMonthWindow(earlyUtc, window)).toBe(true);
  });

  it("includes the first instant of the month and excludes the first instant of the next one", () => {
    expect(isInsideMonthWindow(new Date("2025-06-01T03:00:00Z"), WINDOW)).toBe(true);
    expect(isInsideMonthWindow(new Date("2025-06-01T02:59:59.999Z"), WINDOW)).toBe(false);
    expect(isInsideMonthWindow(new Date("2025-06-30T23:59:59.999Z"), WINDOW)).toBe(true);
    expect(isInsideMonthWindow(new Date("2025-07-01T03:00:00Z"), WINDOW)).toBe(false);
  });

  it("rolls over into January of the next year", () => {
    const window = currentMonthWindow(new Date("2025-12-15T12:00:00Z"));

    expect(window.label).toBe("diciembre de 2025");
    expect(window.start.toISOString()).toBe("2025-12-01T03:00:00.000Z");
    expect(window.end.toISOString()).toBe("2026-01-01T03:00:00.000Z");
  });

  it("tiles a whole DST-free year without gaps or overlaps", () => {
    const windows = Array.from({ length: 12 }, (_, monthIndex) =>
      currentMonthWindow(new Date(Date.UTC(2025, monthIndex, 15, 12))),
    );

    windows.forEach((window, monthIndex) => {
      expect(window.year).toBe(2025);
      expect(window.monthIndex).toBe(monthIndex);
      expect(window.label).toBe(`${AR_MONTH_NAMES[monthIndex]} de 2025`);
      // Medianoche en Buenos Aires es siempre 03:00 UTC: Argentina no cambia de hora.
      expect(window.start.getUTCHours()).toBe(3);
      expect(window.start.getUTCMinutes()).toBe(0);
      expect(window.start.getUTCSeconds()).toBe(0);
      expect(window.end.getTime()).toBeGreaterThan(window.start.getTime());
    });

    for (let monthIndex = 0; monthIndex < 11; monthIndex += 1) {
      expect(windows[monthIndex].end.toISOString()).toBe(windows[monthIndex + 1].start.toISOString());
    }
    expect(windows[11].end.toISOString()).toBe("2026-01-01T03:00:00.000Z");
  });

  it("names the month in Spanish", () => {
    expect(AR_MONTH_NAMES).toHaveLength(12);
    expect(monthLabel(2025, 2)).toBe("marzo de 2025");
    expect(monthLabel(2026, 0)).toBe("enero de 2026");
  });
});

describe("countable order statuses", () => {
  it("counts exactly the paid and delivered orders", () => {
    expect(COUNTABLE_ORDER_STATUSES).toEqual(["paid", "delivered"]);
    expect(isCountableOrderStatus("paid")).toBe(true);
    expect(isCountableOrderStatus("delivered")).toBe(true);
    expect(isCountableOrderStatus("pending")).toBe(false);
    expect(isCountableOrderStatus("cancelled")).toBe(false);
  });
});

describe("sumMonthRevenueCents", () => {
  it("adds only the paid and delivered orders", () => {
    const total = sumMonthRevenueCents(
      [
        order({ id: 1, status: "paid", totalCents: 10_000 }),
        order({ id: 2, status: "delivered", totalCents: 5_000 }),
        order({ id: 3, status: "pending", totalCents: 999_999 }),
        order({ id: 4, status: "cancelled", totalCents: 888_888 }),
      ],
      WINDOW,
    );

    expect(total).toBe(15_000);
  });

  it("ignores a countable order created before the month", () => {
    const total = sumMonthRevenueCents(
      [
        order({ id: 1, status: "paid", totalCents: 7_777, createdAt: new Date("2025-05-31T12:00:00Z") }),
        order({ id: 2, status: "delivered", totalCents: 1_234 }),
      ],
      WINDOW,
    );

    expect(total).toBe(1_234);
  });

  it("keeps the money in integer cents", () => {
    const total = sumMonthRevenueCents(
      [order({ id: 1, totalCents: 1_234 }), order({ id: 2, totalCents: 5_678 })],
      WINDOW,
    );

    expect(total).toBe(6_912);
    expect(Number.isInteger(total)).toBe(true);
  });

  it("returns zero when no order counts", () => {
    expect(sumMonthRevenueCents([], WINDOW)).toBe(0);
    expect(sumMonthRevenueCents([order({ id: 1, status: "pending", totalCents: 5_000 })], WINDOW)).toBe(0);
  });
});

describe("rankBestSellers", () => {
  it("ranks by units sold, most sold first, and numbers the positions", () => {
    const ranked = rankBestSellers(
      [
        order({ id: 1, items: [item({ productSlug: "corpino", productName: "Corpiño", quantity: 3 })] }),
        order({ id: 2, items: [item({ productSlug: "bombacha", productName: "Bombacha", quantity: 5 })] }),
      ],
      WINDOW,
    );

    expect(ranked.map((row) => row.productSlug)).toEqual(["bombacha", "corpino"]);
    expect(ranked.map((row) => row.position)).toEqual([1, 2]);
    expect(ranked[0]).toMatchObject({
      productName: "Bombacha",
      units: 5,
      revenueCents: 5_000,
    });
  });

  it("breaks a tie in units by product name", () => {
    const ranked = rankBestSellers(
      [
        order({ id: 1, items: [item({ productSlug: "zapato", productName: "Zapatón", quantity: 4 })] }),
        order({ id: 2, items: [item({ productSlug: "algodon", productName: "Algodón", quantity: 4 })] }),
      ],
      WINDOW,
    );

    expect(ranked.map((row) => row.productName)).toEqual(["Algodón", "Zapatón"]);
    expect(ranked.map((row) => row.units)).toEqual([4, 4]);
  });

  it("counts units and revenue only from paid and delivered orders", () => {
    const ranked = rankBestSellers(
      [
        order({
          id: 1,
          status: "paid",
          items: [item({ productSlug: "corpino", quantity: 2, unitPriceCents: 1_500 })],
        }),
        order({
          id: 2,
          status: "pending",
          items: [item({ productSlug: "corpino", quantity: 100, unitPriceCents: 1_500 })],
        }),
        order({
          id: 3,
          status: "cancelled",
          items: [item({ productSlug: "corpino", quantity: 50, unitPriceCents: 1_500 })],
        }),
      ],
      WINDOW,
    );

    expect(ranked).toHaveLength(1);
    expect(ranked[0]).toMatchObject({ units: 2, revenueCents: 3_000 });
  });

  it("sums the revenue each product produced from its own line prices", () => {
    const ranked = rankBestSellers(
      [
        order({
          id: 1,
          items: [
            item({ productSlug: "corpino", quantity: 2, unitPriceCents: 1_000 }),
            item({ productSlug: "corpino", quantity: 1, unitPriceCents: 2_500 }),
          ],
        }),
      ],
      WINDOW,
    );

    expect(ranked[0]).toMatchObject({ units: 3, revenueCents: 4_500 });
  });

  it("shows the name from the most recent countable order", () => {
    const ranked = rankBestSellers(
      [
        order({
          id: 1,
          createdAt: new Date("2025-06-02T12:00:00Z"),
          items: [item({ productSlug: "corpino", productName: "Corpiño viejo", quantity: 1 })],
        }),
        order({
          id: 2,
          createdAt: new Date("2025-06-20T12:00:00Z"),
          items: [item({ productSlug: "corpino", productName: "Corpiño nuevo", quantity: 1 })],
        }),
      ],
      WINDOW,
    );

    expect(ranked[0]?.productName).toBe("Corpiño nuevo");
    expect(ranked[0]?.units).toBe(2);
  });

  it("leaves out products that only sold before the month", () => {
    const ranked = rankBestSellers(
      [
        order({
          id: 1,
          createdAt: new Date("2025-05-20T12:00:00Z"),
          items: [item({ productSlug: "viejo", quantity: 9 })],
        }),
      ],
      WINDOW,
    );

    expect(ranked).toEqual([]);
  });

  it("keeps only the top five products", () => {
    const orders = Array.from({ length: 6 }, (_, index) =>
      order({
        id: index + 1,
        items: [
          item({
            productSlug: `producto-${index}`,
            productName: `Producto ${index}`,
            quantity: index + 1,
          }),
        ],
      }),
    );

    const ranked = rankBestSellers(orders, WINDOW);

    expect(BEST_SELLERS_LIMIT).toBe(5);
    expect(ranked).toHaveLength(BEST_SELLERS_LIMIT);
    expect(ranked.map((row) => row.units)).toEqual([6, 5, 4, 3, 2]);
    expect(ranked.map((row) => row.position)).toEqual([1, 2, 3, 4, 5]);
  });

  it("returns an empty list when nothing was sold", () => {
    expect(rankBestSellers([], WINDOW)).toEqual([]);
  });
});

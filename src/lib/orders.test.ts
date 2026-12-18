import { describe, expect, it, vi } from "vitest";
import type { ResolvedCart, ResolvedCartLine } from "./cart-pricing";
import {
  createOrder,
  generateOrderCode,
  planOrder,
  type NewOrder,
  type OrderDeps,
} from "./orders";

const line = (overrides: Partial<ResolvedCartLine> = {}): ResolvedCartLine => ({
  variantId: 11,
  productSlug: "conjunto-encaje-rosa",
  productName: "Conjunto de encaje Rosa",
  size: "S",
  color: "Rosa",
  imageUrl: "/seed/conjunto-encaje-rosa-1.svg",
  imageAlt: "Conjunto de encaje Rosa",
  unitPriceCents: 2_490_000,
  quantity: 1,
  available: true,
  maxQuantity: 3,
  ...overrides,
});

const cart = (lines: ResolvedCartLine[]): ResolvedCart => ({
  lines,
  totalCents: lines.reduce(
    (total, item) =>
      item.available ? total + item.unitPriceCents * Math.min(item.quantity, item.maxQuantity) : total,
    0,
  ),
  hasUnavailable: lines.some((item) => !item.available),
});

const input = (lines: unknown = [{ variantId: 11, quantity: 1 }]) => ({
  customerName: "Ana Gómez",
  customerPhone: "381 472 8682",
  notes: "Lo antes posible",
  lines,
});

function depsWith(overrides: Partial<OrderDeps> = {}): OrderDeps & { saveOrder: ReturnType<typeof vi.fn> } {
  const saveOrder = vi.fn<OrderDeps["saveOrder"]>(async () => {});
  return {
    resolveCart: async (lines) =>
      cart(lines.map((cartLine) => line({ variantId: cartLine.variantId, quantity: cartLine.quantity }))),
    saveOrder,
    ...overrides,
  } as OrderDeps & { saveOrder: ReturnType<typeof vi.fn> };
}

describe("generateOrderCode", () => {
  it("builds a short readable reference", () => {
    expect(generateOrderCode(() => 0)).toBe("LB-222222");
    expect(generateOrderCode(() => 0.999999)).toMatch(/^LB-[2-9A-HJ-NP-Z]{6}$/);
  });
});

describe("planOrder", () => {
  it("prices the order from the resolved cart", () => {
    const plan = planOrder(cart([line({ quantity: 2 }), line({ variantId: 12, unitPriceCents: 690_000 })]));
    expect(plan).toMatchObject({ ok: true, totalCents: 5_670_000 });
  });

  it("refuses an unavailable product", () => {
    const plan = planOrder(cart([line({ available: false })]));
    expect(plan).toMatchObject({ ok: false });
    expect(plan.ok === false && plan.message).toContain("Conjunto de encaje Rosa");
  });

  it("refuses a quantity above the available stock", () => {
    const plan = planOrder(cart([line({ quantity: 5, maxQuantity: 2 })]));
    expect(plan).toMatchObject({ ok: false });
    expect(plan.ok === false && plan.message).toContain("Solo quedan 2");
  });
});

describe("createOrder", () => {
  it("stores the order with server prices and snapshots the items", async () => {
    const deps = depsWith();
    const result = await createOrder(input([{ variantId: 11, quantity: 2 }]), {
      ...deps,
      resolveCart: async () => cart([line({ quantity: 2 })]),
    });

    expect(result).toMatchObject({ ok: true, totalCents: 4_980_000 });
    expect(deps.saveOrder).toHaveBeenCalledTimes(1);

    const saved = deps.saveOrder.mock.calls[0]?.[0] as NewOrder;
    expect(saved.customerName).toBe("Ana Gómez");
    expect(saved.items).toEqual([
      {
        variantId: 11,
        productSlug: "conjunto-encaje-rosa",
        productName: "Conjunto de encaje Rosa",
        size: "S",
        color: "Rosa",
        unitPriceCents: 2_490_000,
        quantity: 2,
      },
    ]);
    expect(saved.code).toMatch(/^LB-/);
  });

  it("does not write anything when stock is not enough", async () => {
    const deps = depsWith({ resolveCart: async () => cart([line({ quantity: 4, maxQuantity: 1 })]) });
    const result = await createOrder(input(), deps);

    expect(result).toMatchObject({ ok: false });
    expect(deps.saveOrder).not.toHaveBeenCalled();
  });

  it("does not write anything when the cart is empty", async () => {
    const deps = depsWith();
    const result = await createOrder(input([]), deps);

    expect(result).toEqual({ ok: false, message: "Tu carrito está vacío." });
    expect(deps.saveOrder).not.toHaveBeenCalled();
  });

  it("rejects bad customer data before pricing anything", async () => {
    const resolveCart = vi.fn<OrderDeps["resolveCart"]>(async () => cart([line()]));
    const deps = depsWith({ resolveCart });
    const result = await createOrder({ ...input(), customerPhone: "abc" }, deps);

    expect(result).toMatchObject({ ok: false });
    expect(resolveCart).not.toHaveBeenCalled();
  });

  it("retries once when the generated code is already taken", async () => {
    const saveOrder = vi
      .fn<OrderDeps["saveOrder"]>()
      .mockRejectedValueOnce({ code: "23505" })
      .mockResolvedValueOnce(undefined);

    const result = await createOrder(input(), depsWith({ saveOrder }));

    expect(result).toMatchObject({ ok: true });
    expect(saveOrder).toHaveBeenCalledTimes(2);
  });

  it("answers with a friendly message when storing fails", async () => {
    const saveOrder = vi.fn<OrderDeps["saveOrder"]>(async () => {
      throw new Error("connection reset");
    });

    const result = await createOrder(input(), depsWith({ saveOrder }));

    expect(result).toEqual({
      ok: false,
      message: "No pudimos guardar tu pedido. Probá de nuevo en un momento.",
    });
  });
});

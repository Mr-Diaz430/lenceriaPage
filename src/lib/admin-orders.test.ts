import { describe, expect, it } from "vitest";
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  buildOrderReplyMessage,
  customerWhatsappUrl,
  filterAndSortOrders,
  formatOrderDateTime,
  isStatusCorrection,
  lineTotalCents,
  nextStatusActionLabel,
  normalNextOrderStatus,
  validateOrderStatusPayload,
  type AdminOrderListItem,
} from "./admin-orders";

describe("order status model", () => {
  it("lists the four states in panel order", () => {
    expect(ORDER_STATUSES).toEqual(["pending", "paid", "delivered", "cancelled"]);
  });

  it("shows everyday Spanish instead of the raw enum value", () => {
    expect(ORDER_STATUS_LABELS).toEqual({
      pending: "Pendiente",
      paid: "Pagado",
      delivered: "Entregado",
      cancelled: "Cancelado",
    });
  });

  it("makes the normal path obvious: pendiente -> pagado -> entregado", () => {
    expect(normalNextOrderStatus("pending")).toBe("paid");
    expect(normalNextOrderStatus("paid")).toBe("delivered");
    expect(normalNextOrderStatus("delivered")).toBeNull();
    expect(normalNextOrderStatus("cancelled")).toBeNull();
  });

  it("labels the normal next step in plain words", () => {
    expect(nextStatusActionLabel("pending")).toBe("Marcar como Pagado");
    expect(nextStatusActionLabel("paid")).toBe("Marcar como Entregado");
    expect(nextStatusActionLabel("delivered")).toBeNull();
    expect(nextStatusActionLabel("cancelled")).toBeNull();
  });

  it("treats every move that is not the normal step as a correction", () => {
    expect(isStatusCorrection("pending", "paid")).toBe(false);
    expect(isStatusCorrection("paid", "delivered")).toBe(false);

    expect(isStatusCorrection("pending", "delivered")).toBe(true);
    expect(isStatusCorrection("paid", "pending")).toBe(true);
    expect(isStatusCorrection("delivered", "paid")).toBe(true);
    expect(isStatusCorrection("delivered", "pending")).toBe(true);
    expect(isStatusCorrection("paid", "cancelled")).toBe(true);
    expect(isStatusCorrection("cancelled", "pending")).toBe(true);
  });

  it("does not call keeping the same state a correction", () => {
    for (const status of ORDER_STATUSES) {
      expect(isStatusCorrection(status, status)).toBe(false);
    }
  });
});

describe("formatOrderDateTime", () => {
  it("shows the date and time in Argentina, not the server timezone", () => {
    expect(formatOrderDateTime(new Date("2025-03-12T17:30:00Z"))).toBe("12/03/2025 14:30");
  });

  it("rolls the day over with Argentina's offset (UTC-3)", () => {
    expect(formatOrderDateTime(new Date("2025-03-13T02:30:00Z"))).toBe("12/03/2025 23:30");
    expect(formatOrderDateTime(new Date("2025-03-13T03:30:00Z"))).toBe("13/03/2025 00:30");
  });
});

const SAMPLE: AdminOrderListItem[] = [
  {
    id: 1,
    code: "LB-AAAAAA",
    customerName: "María López",
    customerPhone: "381 472 8682",
    totalCents: 100_000,
    status: "pending",
    createdAt: new Date("2025-03-01T12:00:00Z"),
  },
  {
    id: 2,
    code: "LB-BBBBBB",
    customerName: "Ana Pérez",
    customerPhone: "3815551234",
    totalCents: 200_000,
    status: "paid",
    createdAt: new Date("2025-03-03T12:00:00Z"),
  },
  {
    id: 3,
    code: "LB-CCCCCC",
    customerName: "Carla Gómez",
    customerPhone: "+54 9 381 600 0000",
    totalCents: 300_000,
    status: "delivered",
    createdAt: new Date("2025-03-02T12:00:00Z"),
  },
];

describe("filterAndSortOrders", () => {
  it("shows the newest order first", () => {
    expect(filterAndSortOrders(SAMPLE).map((order) => order.id)).toEqual([2, 3, 1]);
  });

  it("filters by status", () => {
    expect(filterAndSortOrders(SAMPLE, { status: "paid" }).map((order) => order.code)).toEqual([
      "LB-BBBBBB",
    ]);
    expect(filterAndSortOrders(SAMPLE, { status: "cancelled" })).toEqual([]);
  });

  it("searches the code without caring about case", () => {
    expect(filterAndSortOrders(SAMPLE, { search: "bbbbbb" }).map((order) => order.id)).toEqual([2]);
  });

  it("searches the customer name without caring about accents", () => {
    expect(filterAndSortOrders(SAMPLE, { search: "perez" }).map((order) => order.id)).toEqual([2]);
    expect(filterAndSortOrders(SAMPLE, { search: "gomez" }).map((order) => order.id)).toEqual([3]);
  });

  it("searches the phone by its digits, with or without spaces", () => {
    expect(filterAndSortOrders(SAMPLE, { search: "8682" }).map((order) => order.id)).toEqual([1]);
    expect(filterAndSortOrders(SAMPLE, { search: "6000000" }).map((order) => order.id)).toEqual([3]);
  });

  it("returns nothing when the search matches no order", () => {
    expect(filterAndSortOrders(SAMPLE, { search: "zzz" })).toEqual([]);
  });

  it("combines the status filter and the search", () => {
    expect(
      filterAndSortOrders(SAMPLE, { status: "pending", search: "maria" }).map((order) => order.id),
    ).toEqual([1]);
    expect(filterAndSortOrders(SAMPLE, { status: "paid", search: "maria" })).toEqual([]);
  });

  it("never reorders the caller's array", () => {
    const idsBefore = SAMPLE.map((order) => order.id);
    filterAndSortOrders(SAMPLE, { search: "maria" });
    expect(SAMPLE.map((order) => order.id)).toEqual(idsBefore);
  });
});

describe("validateOrderStatusPayload", () => {
  it("accepts a known state and normalizes the code", () => {
    const result = validateOrderStatusPayload({ code: " lb-abc123 ", status: "paid" });
    expect(result).toEqual({ ok: true, value: { code: "LB-ABC123", status: "paid" } });
  });

  it("rejects an unknown state with a clear message", () => {
    const result = validateOrderStatusPayload({ code: "LB-ABC123", status: "shipped" });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toBe("Elegí un estado válido.");
  });

  it("rejects an empty or missing code", () => {
    for (const code of ["", "   ", undefined, 42]) {
      const result = validateOrderStatusPayload({ code, status: "paid" });
      expect(result.ok, String(code)).toBe(false);
      if (result.ok) continue;
      expect(result.message).toBe("No encontramos ese pedido.");
    }
  });

  it("rejects a code longer than the schema allows", () => {
    const result = validateOrderStatusPayload({ code: "LB-1234567890", status: "paid" });
    expect(result.ok).toBe(false);
  });
});

describe("lineTotalCents", () => {
  it("multiplies unit price by quantity", () => {
    expect(lineTotalCents({ unitPriceCents: 1_250_000, quantity: 2 })).toBe(2_500_000);
  });
});

describe("WhatsApp helpers", () => {
  it("writes a short, plain message for the customer", () => {
    expect(buildOrderReplyMessage({ code: "LB-ABC123", customerName: "María López" })).toBe(
      "¡Hola María! Te escribo por tu pedido LB-ABC123.",
    );
  });

  it("opens WhatsApp with the customer's number, never the shop's", () => {
    expect(customerWhatsappUrl("+54 9 381 472 8682")).toBe("https://wa.me/5493814728682");
  });

  it("prefills the message in the link", () => {
    const url = customerWhatsappUrl("3814728682", "¡Hola María!");
    expect(url.startsWith("https://wa.me/3814728682?text=")).toBe(true);
    expect(decodeURIComponent(url.split("?text=")[1] ?? "")).toBe("¡Hola María!");
  });
});

import { describe, expect, it } from "vitest";
import { site } from "@/config/site";
import { buildOrderMessage, whatsappChatUrl } from "./whatsapp";

const order = {
  code: "LB-7QK4M2",
  customerName: "Ana Gómez",
  totalCents: 5_670_000,
  items: [
    {
      productName: "Conjunto de encaje Rosa",
      size: "S",
      color: "Rosa",
      quantity: 2,
      unitPriceCents: 2_490_000,
    },
    {
      productName: "Bombacha vedetina Negra",
      size: "M",
      color: null,
      quantity: 1,
      unitPriceCents: 690_000,
    },
  ],
};

describe("buildOrderMessage", () => {
  it("lists every item with size, color, quantity and line total", () => {
    const message = buildOrderMessage(order);
    expect(message).toContain("Pedido: LB-7QK4M2");
    expect(message).toContain("1) Conjunto de encaje Rosa — Talle S / Rosa — x2 — $49.800");
    expect(message).toContain("2) Bombacha vedetina Negra — Talle M — x1 — $6.900");
  });

  it("states the total and who the order belongs to", () => {
    const message = buildOrderMessage(order);
    expect(message).toContain("Total: $56.700");
    expect(message).toContain("A nombre de: Ana Gómez");
    expect(message).toContain(site.name);
  });
});

describe("whatsappChatUrl", () => {
  it("points at the configured number with the message encoded", () => {
    const url = whatsappChatUrl(buildOrderMessage(order));
    expect(url.startsWith("https://wa.me/543814728682?text=")).toBe(true);
    expect(decodeURIComponent(url.split("?text=")[1] ?? "")).toContain("Pedido: LB-7QK4M2");
  });

  it("works without a message", () => {
    expect(whatsappChatUrl()).toBe("https://wa.me/543814728682");
  });
});

import { describe, expect, it } from "vitest";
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
    const message = buildOrderMessage(order, "LenceriaWeb");
    expect(message).toContain("Pedido: LB-7QK4M2");
    expect(message).toContain("1) Conjunto de encaje Rosa — Talle S / Rosa — x2 — $49.800");
    expect(message).toContain("2) Bombacha vedetina Negra — Talle M — x1 — $6.900");
  });

  it("states the total and who the order belongs to", () => {
    const message = buildOrderMessage(order, "LenceriaWeb");
    expect(message).toContain("Total: $56.700");
    expect(message).toContain("A nombre de: Ana Gómez");
  });

  it("greets the store name passed in", () => {
    const message = buildOrderMessage(order, "Boutique Luna");
    expect(message).toContain("¡Hola Boutique Luna! Quiero confirmar este pedido:");
  });

  it("keeps the existing message text unchanged", () => {
    expect(buildOrderMessage(order, "LenceriaWeb")).toBe(
      [
        "¡Hola LenceriaWeb! Quiero confirmar este pedido:",
        "",
        "Pedido: LB-7QK4M2",
        "1) Conjunto de encaje Rosa — Talle S / Rosa — x2 — $49.800",
        "2) Bombacha vedetina Negra — Talle M — x1 — $6.900",
        "",
        "Total: $56.700",
        "A nombre de: Ana Gómez",
      ].join("\n"),
    );
  });
});

describe("whatsappChatUrl", () => {
  it("points at the number passed in with the message encoded", () => {
    const url = whatsappChatUrl("5491100000000", buildOrderMessage(order, "LenceriaWeb"));
    expect(url.startsWith("https://wa.me/5491100000000?text=")).toBe(true);
    expect(decodeURIComponent(url.split("?text=")[1] ?? "")).toContain("Pedido: LB-7QK4M2");
  });

  it("uses the number passed in instead of the config default", () => {
    expect(whatsappChatUrl("5491100000000")).toBe("https://wa.me/5491100000000");
  });

  it("keeps the same digits for a number typed with spaces, dashes, parentheses or a +", () => {
    expect(whatsappChatUrl("+54 381 472 8682")).toBe("https://wa.me/543814728682");
    expect(whatsappChatUrl("+54-381-472-8682")).toBe("https://wa.me/543814728682");
    expect(whatsappChatUrl("(0381) 472 8682")).toBe("https://wa.me/03814728682");
  });
});

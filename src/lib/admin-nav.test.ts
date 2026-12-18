import { describe, expect, it } from "vitest";
import { ADMIN_NAV, ADMIN_NAV_ICONS } from "./admin-nav";

/**
 * The panel navigation is data, not markup (T3, T7): these tests protect the
 * contract later tasks rely on when they add a section in one place.
 */
describe("ADMIN_NAV", () => {
  it("points to exactly the five panel sections", () => {
    expect(ADMIN_NAV.map((item) => item.href)).toEqual([
      "/admin/productos",
      "/admin/categorias",
      "/admin/pedidos",
      "/admin/ajustes",
      "/admin/estadisticas",
    ]);
  });

  it("sends the “cómo va el mes” card to the stats screen", () => {
    const stats = ADMIN_NAV.find((item) => item.label === "Cómo va el mes");

    expect(stats?.href).toBe("/admin/estadisticas");
  });

  it("never repeats the same path", () => {
    const hrefs = ADMIN_NAV.map((item) => item.href);

    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("keeps every href inside /admin/ so the guard always covers it", () => {
    for (const item of ADMIN_NAV) {
      expect(item.href.startsWith("/admin/")).toBe(true);
    }
  });

  it("labels every entry with a non-empty Spanish label, description and known icon", () => {
    for (const item of ADMIN_NAV) {
      expect(item.label.trim().length).toBeGreaterThan(0);
      expect(item.description.trim().length).toBeGreaterThan(0);
      expect(ADMIN_NAV_ICONS).toContain(item.icon);
    }
  });
});

import { describe, expect, it } from "vitest";
import { site } from "@/config/site";
import { texts } from "@/config/texts";
import {
  getSettings,
  mergeSettings,
  SETTINGS_DEFAULTS,
  SETTINGS_KEYS,
  validateSettingsWrite,
  type SettingsRow,
} from "./settings";

function rows(...entries: Array<[string, string]>): SettingsRow[] {
  return entries.map(([key, value]) => ({ key, value }));
}

describe("mergeSettings", () => {
  it("falls back to the config value when a row is missing", () => {
    const merged = mergeSettings([]);
    expect(merged.siteName).toBe(site.name);
    expect(merged.whatsappNumber).toBe(site.whatsappNumber);
  });

  it("treats a blank stored row as missing", () => {
    const merged = mergeSettings(rows([SETTINGS_KEYS.siteName, "   "]));
    expect(merged.siteName).toBe(site.name);
  });

  it("lets a stored row win over the fallback", () => {
    const merged = mergeSettings(rows([SETTINGS_KEYS.siteName, "Boutique Luna"]));
    expect(merged.siteName).toBe("Boutique Luna");
    expect(merged.whatsappNumber).toBe(site.whatsappNumber);
  });

  it("lets a stored text win over the code default", () => {
    const merged = mergeSettings(
      rows(
        [SETTINGS_KEYS.aboutText, "Un texto propio."],
        [SETTINGS_KEYS.shippingText, "Un envío propio."],
      ),
    );
    expect(merged.aboutText).toBe("Un texto propio.");
    expect(merged.shippingText).toBe("Un envío propio.");
  });

  it("falls back to the code default for a blank stored text", () => {
    const merged = mergeSettings(
      rows([SETTINGS_KEYS.aboutText, "   "], [SETTINGS_KEYS.shippingText, ""]),
    );
    expect(merged.aboutText).toBe(texts.aboutText);
    expect(merged.shippingText).toBe(texts.shippingText);
  });

  it("ignores a row whose key no stage knows about", () => {
    const merged = mergeSettings(
      rows(["site.color", "#ff00ff"], [SETTINGS_KEYS.whatsappNumber, "+5491100000000"]),
    );
    expect(merged).toEqual({
      siteName: site.name,
      whatsappNumber: "+5491100000000",
      aboutText: texts.aboutText,
      shippingText: texts.shippingText,
    });
  });
});

describe("getSettings", () => {
  it("reads stored rows through the injected source and merges them over the defaults", async () => {
    const merged = await getSettings(async () =>
      rows([SETTINGS_KEYS.siteName, "Boutique Luna"]),
    );
    expect(merged).toEqual({
      siteName: "Boutique Luna",
      whatsappNumber: site.whatsappNumber,
      aboutText: texts.aboutText,
      shippingText: texts.shippingText,
    });
  });

  it("exposes the provisional config and texts as the default settings", () => {
    expect(SETTINGS_DEFAULTS).toEqual({
      siteName: site.name,
      whatsappNumber: site.whatsappNumber,
      aboutText: texts.aboutText,
      shippingText: texts.shippingText,
    });
  });
});

describe("validateSettingsWrite", () => {
  it("accepts a well-formed number and trims the store name", () => {
    const result = validateSettingsWrite({
      siteName: "  Boutique Luna  ",
      whatsappNumber: "+54 381 472 8682",
      aboutText: "Un texto propio.",
      shippingText: "Un envío propio.",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.siteName).toBe("Boutique Luna");
    expect(result.value.whatsappNumber).toBe("+54 381 472 8682");
  });

  it("rejects a value that is not a phone number", () => {
    const result = validateSettingsWrite({
      siteName: "Boutique Luna",
      whatsappNumber: "no-es-un-número",
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.whatsappNumber).toBeTruthy();
  });

  it("requires the store name and the WhatsApp number", () => {
    const missingName = validateSettingsWrite({
      siteName: "  ",
      whatsappNumber: "+543814728682",
    });
    expect(missingName.ok).toBe(false);
    if (!missingName.ok) expect(missingName.errors.siteName).toBeTruthy();

    const missingPhone = validateSettingsWrite({ siteName: "Boutique Luna" });
    expect(missingPhone.ok).toBe(false);
    if (!missingPhone.ok) expect(missingPhone.errors.whatsappNumber).toBeTruthy();
  });

  it("allows clearing a text so the reader falls back to the default", () => {
    const result = validateSettingsWrite({
      siteName: "Boutique Luna",
      whatsappNumber: "+543814728682",
      aboutText: "",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.aboutText).toBe("");
  });
});

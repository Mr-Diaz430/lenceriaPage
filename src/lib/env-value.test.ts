import { describe, expect, it } from "vitest";
import { escapeEnvValue } from "./env-value";

const HASH = "scrypt$16384$8$1$AbCde$XyZ";

describe("escapeEnvValue", () => {
  it("escapes every dollar sign in a scrypt hash", () => {
    expect(escapeEnvValue(HASH)).toBe("scrypt\\$16384\\$8\\$1\\$AbCde\\$XyZ");
  });

  it("leaves no dollar sign unescaped", () => {
    const escaped = escapeEnvValue(HASH);
    for (const match of escaped.matchAll(/\$/g)) {
      expect(escaped[match.index - 1]).toBe("\\");
    }
  });

  it("reverses back to the original value byte for byte", () => {
    expect(escapeEnvValue(HASH).replaceAll("\\$", "$")).toBe(HASH);
  });

  it("returns a value without dollar signs unchanged", () => {
    const secret = "AbCde_1-2Zx.+/=";
    expect(escapeEnvValue(secret)).toBe(secret);
  });

  it("touches no character other than the dollar signs", () => {
    expect(escapeEnvValue("a-b_c.d+e/f=g")).toBe("a-b_c.d+e/f=g");
  });
});

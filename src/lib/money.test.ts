import { describe, expect, it } from "vitest";
import { formatArs } from "./money";

describe("formatArs", () => {
  it("formats round peso prices the way the owner writes them", () => {
    expect(formatArs(2_490_000)).toBe("$24.900");
    expect(formatArs(690_000)).toBe("$6.900");
    expect(formatArs(12_345_678_900)).toBe("$123.456.789");
  });

  it("keeps a comma only when the price carries cents", () => {
    expect(formatArs(1_550)).toBe("$15,50");
    expect(formatArs(999)).toBe("$9,99");
  });

  it("formats zero and negative amounts without breaking", () => {
    expect(formatArs(0)).toBe("$0");
    expect(formatArs(-150_000)).toBe("-$1.500");
  });
});

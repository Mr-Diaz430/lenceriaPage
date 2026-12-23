import { describe, expect, it } from "vitest";
import { legal, legalFields, unresolvedLegal } from "@/config/legal";
import {
  isLegalMarker,
  isUnresolvedLegalField,
  legalMarker,
  renderLegalField,
  renderLegalFields,
  unresolvedLegalFields,
} from "./legal";

/**
 * These tests assert what the pages actually show, never a boolean flag or an
 * internal record: the safety property of the legal copy is "an unresolved value
 * is printed as a visible marker", so the assertions are on rendered strings.
 */

describe("legalMarker", () => {
  it("wraps a label in the bracketed marker the pages print", () => {
    expect(legalMarker("CUIT")).toBe("[COMPLETAR: CUIT]");
    expect(legalMarker("Razón social")).toBe("[COMPLETAR: RAZÓN SOCIAL]");
  });
});

describe("renderLegalField", () => {
  it("renders a value that is still its own marker as that same marker", () => {
    expect(renderLegalField("CUIT", "[COMPLETAR: CUIT]")).toBe("[COMPLETAR: CUIT]");
  });

  it("renders an empty value as a visible marker instead of a hole", () => {
    expect(renderLegalField("CUIT", "")).toBe("[COMPLETAR: CUIT]");
    expect(renderLegalField("CUIT", "   ")).toBe("[COMPLETAR: CUIT]");
  });

  it("realigns a marker that was pasted under the wrong label", () => {
    expect(renderLegalField("Domicilio legal", "[COMPLETAR: CUIT]")).toBe(
      "[COMPLETAR: DOMICILIO LEGAL]",
    );
  });

  it("renders a filled value as itself, without the marker", () => {
    const rendered = renderLegalField("CUIT", " 30-12345678-9 ");
    expect(rendered).toBe("30-12345678-9");
    expect(isLegalMarker(rendered)).toBe(false);
  });

  it("never returns an empty string for any unresolved input", () => {
    for (const value of ["", " ", "\n\t", "[COMPLETAR: CUIT]"]) {
      const rendered = renderLegalField("CUIT", value);
      expect(rendered.trim().length).toBeGreaterThan(0);
      expect(rendered).toBe("[COMPLETAR: CUIT]");
    }
  });
});

describe("the shipped legal config", () => {
  it("prints every seller datum as a visible marker, never as an invented identity", () => {
    for (const field of legalFields) {
      const rendered = renderLegalField(field.label, field.value);
      expect(rendered).toMatch(/^\[COMPLETAR: .+\]$/);
    }
  });

  it("lists every seller datum as unresolved, because the owner has not supplied it", () => {
    const renderedLabels = renderLegalFields(legalFields).map((field) => field.label);
    expect(unresolvedLegalFields(legalFields)).toEqual(renderedLabels);
    expect(unresolvedLegalFields(legalFields)).toEqual([
      "Razón social",
      "CUIT",
      "Domicilio legal",
      "Email de contacto",
      "Jurisdicción",
    ]);
    // The list `src/config/legal.ts` publishes is the same set, in reading order.
    expect(unresolvedLegal).toEqual(unresolvedLegalFields(legalFields));
  });

  it("keeps razón social, CUIT, domicilio, email and jurisdiction single-sourced", () => {
    expect(legalFields.map((field) => field.value)).toEqual([
      legal.businessName,
      legal.cuit,
      legal.legalAddress,
      legal.contactEmail,
      legal.jurisdiction,
    ]);
    for (const field of legalFields) {
      expect(isUnresolvedLegalField(field.value)).toBe(true);
    }
  });

  it("renders no field as an empty string", () => {
    for (const field of renderLegalFields(legalFields)) {
      expect(field.value.trim().length).toBeGreaterThan(0);
    }
  });
});

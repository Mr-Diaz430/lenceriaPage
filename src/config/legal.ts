import { unresolvedLegalFields, type LegalField } from "@/lib/legal";

/**
 * The seller's legal identity (T11, S12), single-sourced.
 *
 * The owner does not have a registered legal identity yet, so every value below
 * is a bracketed marker. Nothing is left blank and nothing is invented: a name
 * such as "Mi Empresa S.A." would read as real data to a shopper and to anyone
 * reviewing the site, so the placeholder has to announce itself as one. Filling a
 * value here updates every legal page at once; the pages never repeat these
 * strings.
 */
export const legal = {
  businessName: "[COMPLETAR: RAZÓN SOCIAL]",
  cuit: "[COMPLETAR: CUIT]",
  legalAddress: "[COMPLETAR: DOMICILIO LEGAL]",
  contactEmail: "[COMPLETAR: EMAIL DE CONTACTO]",
  jurisdiction: "[COMPLETAR: JURISDICCIÓN]",
} as const;

/** The seller block the legal pages print, in reading order. */
export const legalFields: readonly LegalField[] = [
  { label: "Razón social", value: legal.businessName },
  { label: "CUIT", value: legal.cuit },
  { label: "Domicilio legal", value: legal.legalAddress },
  { label: "Email de contacto", value: legal.contactEmail },
  { label: "Jurisdicción", value: legal.jurisdiction },
];

/** What the owner still has to fill in; empty once every marker is replaced. */
export const unresolvedLegal: readonly string[] = unresolvedLegalFields(legalFields);

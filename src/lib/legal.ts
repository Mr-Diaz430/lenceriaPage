/**
 * Legal copy rendering (T11, S12).
 *
 * The shop has no registered legal identity yet, so every unresolved datum is a
 * bracketed marker instead of an empty string or a plausible-looking name. Pages
 * never print `legal.*` directly: they print `renderLegalField`, which turns a
 * blank or still-marked value back into a visible marker. That is the safety
 * property: a missing datum always reads as missing, never as real data and
 * never as a hole in the sentence.
 */

/** One datum of the seller's legal identity, as `src/config/legal.ts` declares it. */
export type LegalField = { label: string; value: string };

const MARKER_PREFIX = "[COMPLETAR: ";
const MARKER_SUFFIX = "]";

/** The visible marker for an unresolved field, e.g. `[COMPLETAR: CUIT]`. */
export function legalMarker(label: string): string {
  return `${MARKER_PREFIX}${label.toUpperCase()}${MARKER_SUFFIX}`;
}

/** Whether `value` is one of the markers this module prints. */
export function isLegalMarker(value: string): boolean {
  const trimmed = value.trim();
  return (
    trimmed.startsWith(MARKER_PREFIX) &&
    trimmed.endsWith(MARKER_SUFFIX) &&
    trimmed.length > MARKER_PREFIX.length + MARKER_SUFFIX.length
  );
}

/** Whether the owner has not filled `value` in yet: blank or still a marker. */
export function isUnresolvedLegalField(value: string): boolean {
  return value.trim() === "" || isLegalMarker(value);
}

/**
 * What a page prints for one legal datum. An empty value (including `""`) and a
 * marker are both unresolved, so both render as the marker for `label`; only a
 * filled value renders as itself. The result is never empty.
 */
export function renderLegalField(label: string, value: string): string {
  return isUnresolvedLegalField(value) ? legalMarker(label) : value.trim();
}

/** The printable seller block: every field routed through `renderLegalField`. */
export function renderLegalFields(fields: readonly LegalField[]): LegalField[] {
  return fields.map((field) => ({
    label: field.label,
    value: renderLegalField(field.label, field.value),
  }));
}

/** The labels of the fields the owner still has to fill in. */
export function unresolvedLegalFields(fields: readonly LegalField[]): string[] {
  return fields.filter((field) => isUnresolvedLegalField(field.value)).map((field) => field.label);
}

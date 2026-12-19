/**
 * Escape a value for a line-based `.env.local` file so Next.js loads it verbatim.
 *
 * Next's environment loader (`@next/env` `expand`) interpolates `$name` and
 * `${name}` references inside every value, and it only keeps a dollar literal
 * when a backslash precedes it (`_resolveEscapeSequences` then turns `\$` back
 * into `$`). Quoting does not help: the loader strips surrounding `'` / `"`
 * before it expands. An unescaped scrypt hash (`scrypt$16384$...`) therefore
 * loses everything from the first `$` on and login fails closed.
 *
 * Apply it exactly once, on the final value: escaping an already-escaped value
 * doubles the backslashes instead of the dollars.
 */
export function escapeEnvValue(value: string): string {
  return value.replaceAll("$", "\\$");
}

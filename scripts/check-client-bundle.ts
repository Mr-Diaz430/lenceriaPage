/**
 * Post-build client-bundle secret guard (S11).
 *
 * Run with `npm run check:bundle` after `npm run build`. Next.js inlines public
 * environment variables at build time, so a server-only variable referenced
 * from a client component ends up as its name (or its literal value) in a
 * chunk under `.next/static`. This check scans the built client output for the
 * three server-only variable names and exits non-zero when one appears.
 *
 * Scanning for the names is enough to catch the leak, so the script never reads
 * `.env.local` and never prints a value: only the offending file path and the
 * variable name.
 *
 * Relative imports are avoided and node builtins are used directly so plain
 * `node` can run this file with its native TypeScript support, like
 * `scripts/admin-credentials.ts`.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const clientOutputDir = join(projectRoot, ".next", "static");

/** Server-only variables that must never be reachable from the browser. */
const SERVER_ONLY_VARIABLES = [
  "CLOUDINARY_API_SECRET",
  "ADMIN_PASSWORD_HASH",
  "ADMIN_SESSION_SECRET",
] as const;

/** Every file under `dir`, recursively. */
function listFiles(dir: string): string[] {
  const files: string[] = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(fullPath));
    else if (entry.isFile()) files.push(fullPath);
  }

  return files;
}

if (!existsSync(clientOutputDir)) {
  console.error(
    `check:bundle: ${relative(projectRoot, clientOutputDir)} does not exist. Run "npm run build" first.`,
  );
  process.exitCode = 1;
} else {
  const files = listFiles(clientOutputDir);

  if (files.length === 0) {
    console.error(
      `check:bundle: ${relative(projectRoot, clientOutputDir)} has no files to scan. Run "npm run build" first.`,
    );
    process.exitCode = 1;
  } else {
    const leaks: { file: string; variable: string }[] = [];

    for (const file of files) {
      const content = readFileSync(file, "utf8");
      for (const variable of SERVER_ONLY_VARIABLES) {
        if (content.includes(variable)) leaks.push({ file, variable });
      }
    }

    if (leaks.length > 0) {
      console.error("check:bundle: server-only variable names found in the client bundle:");
      for (const leak of leaks) {
        console.error(`  - ${relative(projectRoot, leak.file)}: ${leak.variable}`);
      }
      console.error(
        "A server-only value is reachable from the browser. Move the reference into a server-only module.",
      );
      process.exitCode = 1;
    } else {
      console.log(
        `check:bundle: scanned ${files.length} files under .next/static; no server-only variable name found.`,
      );
    }
  }
}

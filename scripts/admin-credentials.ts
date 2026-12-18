/**
 * Owner credential generator (S3/S10).
 *
 * Run with `npm run admin:credentials -- "mi-contraseña"`. It prints the two
 * lines to paste into the untracked `.env.local`:
 *
 *   ADMIN_SESSION_SECRET=<fresh 32-byte HMAC secret>
 *   ADMIN_PASSWORD_HASH=scrypt$...
 *
 * With no password argument it generates a random one and prints it as a
 * comment so the owner can use it to enter the panel. It writes no file and
 * logs nothing else. The password itself is never persisted, only its hash.
 *
 * Relative imports carry an explicit `.ts` extension so plain `node` can run
 * this file without a transpiler, like `src/db/seed.ts`.
 */
import { randomBytes } from "node:crypto";
import { hashPassword } from "../src/lib/auth.ts";

const providedPassword = process.argv[2];
const password = providedPassword ?? randomBytes(12).toString("base64url");

console.log(`ADMIN_SESSION_SECRET=${randomBytes(32).toString("base64url")}`);
console.log(`ADMIN_PASSWORD_HASH=${hashPassword(password)}`);

if (!providedPassword) {
  console.log(`# Contraseña generada (usala para entrar al panel): ${password}`);
}

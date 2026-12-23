// First import: loads the `.env*` files `drizzle-kit` reads. `src/db/index.ts`
// itself never loads them, so `@/db` consumers (the app, Vitest) keep resolving
// what Next resolved.
import "./src/db/load-env.ts";
import { defineConfig } from "drizzle-kit";
import { databaseUrl } from "./src/db/index.ts";

/**
 * Migrations use the exact same connection resolution as the app: local Docker
 * Postgres by default, `DATABASE_URL` (Neon) in production.
 */
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: databaseUrl(),
  },
});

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

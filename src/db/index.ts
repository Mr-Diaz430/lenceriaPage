import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.ts";

/**
 * Local development connection string, matching `compose.yml`.
 * Deployments always provide `DATABASE_URL` (Neon) from the platform.
 */
const LOCAL_DEV_URL = "postgres://lenceria:lenceria@localhost:5432/lenceria";

/** Running on Vercel (or any host that sets `VERCEL`): the local fallback is meaningless there. */
function isDeployed(): boolean {
  return Boolean(process.env.VERCEL);
}

export function databaseUrl(): string {
  const fromEnv = process.env.DATABASE_URL?.trim();
  if (fromEnv) return fromEnv;
  if (isDeployed()) {
    throw new Error("DATABASE_URL is required in a deployment.");
  }
  return LOCAL_DEV_URL;
}

export type Database = PostgresJsDatabase<typeof schema>;

type DbGlobal = typeof globalThis & {
  __lenceriaSql?: ReturnType<typeof postgres>;
  __lenceriaDb?: Database;
};

const globalForDb = globalThis as DbGlobal;

function sqlClient(): ReturnType<typeof postgres> {
  globalForDb.__lenceriaSql ??= postgres(databaseUrl(), {
    // Serverless functions and pooled Neon connections want a single, short
    // lived connection without prepared statements.
    max: 1,
    prepare: false,
    idle_timeout: 20,
  });
  return globalForDb.__lenceriaSql;
}

/**
 * Lazy so `next build` never needs a database, and dev hot reloads reuse the
 * same pool instead of leaking connections.
 */
export function getDb(): Database {
  globalForDb.__lenceriaDb ??= drizzle(sqlClient(), { schema });
  return globalForDb.__lenceriaDb;
}

export async function closeDb(): Promise<void> {
  await globalForDb.__lenceriaSql?.end({ timeout: 5 });
  globalForDb.__lenceriaSql = undefined;
  globalForDb.__lenceriaDb = undefined;
}

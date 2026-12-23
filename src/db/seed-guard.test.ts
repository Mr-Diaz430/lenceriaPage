import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { seedRefusalReason } from "./seed-guard";

const SEED_SCRIPT = fileURLToPath(new URL("./seed.ts", import.meta.url));
const REPO_ROOT = fileURLToPath(new URL("../../", import.meta.url));

const LOCAL_DATABASE_URL = "postgres://lenceria:lenceria@localhost:5432/lenceria";
const LOOPBACK_DATABASE_URL = "postgres://lenceria:lenceria@127.0.0.1:5432/lenceria";
const IPV6_LOOPBACK_DATABASE_URL = "postgres://lenceria:lenceria@[::1]:5432/lenceria";
const DOCKER_DATABASE_URL = "postgres://lenceria:lenceria@db:5432/lenceria";
const REMOTE_DATABASE_URL = "postgres://owner:secret@ep-production.invalid:5432/lenceria";

/** The exact stderr the guard prints when it refuses a production run. */
const PRODUCTION_REFUSAL_MESSAGE =
  'Refusing to seed: NODE_ENV is "production". Seeding resets the catalog tables and inserts placeholder products, which would destroy the real catalog and photos with no undo. The real catalog is loaded through the owner admin panel, never by seeding.';

type AllowedHostCase = [label: string, url: string];

/** The three variables the guard reads, controlled explicitly per case. */
type SeedCaseEnv = {
  NODE_ENV: "development" | "production" | "test";
  DATABASE_URL?: string;
  VERCEL?: string;
};

type RefusalCase = {
  label: string;
  env: SeedCaseEnv;
  reason: string;
};

const ALLOWED_HOST_CASES: AllowedHostCase[] = [
  ["localhost", LOCAL_DATABASE_URL],
  ["127.0.0.1", LOOPBACK_DATABASE_URL],
  ["::1", IPV6_LOOPBACK_DATABASE_URL],
  ["the docker db host", DOCKER_DATABASE_URL],
];

const REFUSAL_CASES: RefusalCase[] = [
  {
    label: "NODE_ENV is production",
    env: { NODE_ENV: "production", DATABASE_URL: REMOTE_DATABASE_URL },
    reason: 'NODE_ENV is "production"',
  },
  { label: "VERCEL is set", env: { NODE_ENV: "test", VERCEL: "1" }, reason: "VERCEL is set" },
  {
    label: "the database host is remote",
    env: { NODE_ENV: "test", DATABASE_URL: REMOTE_DATABASE_URL },
    reason: "ep-production.invalid",
  },
];

function resolveTo(url: string): () => string {
  return () => url;
}

function runSeed({ NODE_ENV, DATABASE_URL, VERCEL }: SeedCaseEnv) {
  // Set the three guard variables explicitly; a value of `undefined` is omitted
  // from the child environment, so an unset variable stays unset.
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    NODE_ENV,
    DATABASE_URL,
    VERCEL,
  };

  return spawnSync(process.execPath, [SEED_SCRIPT], {
    cwd: REPO_ROOT,
    env,
    encoding: "utf8",
    timeout: 30_000,
  });
}

type SeedRunResult = { status: number | null; stdout: string; stderr: string };

function runSeedAsync({ NODE_ENV, DATABASE_URL, VERCEL }: SeedCaseEnv): Promise<SeedRunResult> {
  return new Promise((resolve) => {
    const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV, DATABASE_URL, VERCEL };
    const child = spawn(process.execPath, [SEED_SCRIPT], {
      cwd: REPO_ROOT,
      env,
      timeout: 30_000,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => (stdout += chunk));
    child.stderr?.on("data", (chunk: string) => (stderr += chunk));
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

describe("seedRefusalReason", () => {
  it.each(ALLOWED_HOST_CASES)("allows %s", (_label, url) => {
    expect(seedRefusalReason({}, resolveTo(url))).toBeNull();
  });

  it("refuses when NODE_ENV is production", () => {
    expect(seedRefusalReason({ NODE_ENV: "production" }, resolveTo(LOCAL_DATABASE_URL))).toBe(
      'NODE_ENV is "production"',
    );
  });

  it("refuses when VERCEL is set, without needing a database URL", () => {
    expect(seedRefusalReason({ VERCEL: "1" }, resolveTo(LOCAL_DATABASE_URL))).toBe("VERCEL is set");
  });

  it("refuses a remote database host", () => {
    expect(seedRefusalReason({}, resolveTo(REMOTE_DATABASE_URL))).toContain("ep-production.invalid");
  });

  it("refuses a remote effective host moved into the query string", () => {
    const hidden = "postgres://lenceria:lenceria@localhost:5432/lenceria?host=ep-production.invalid";
    expect(seedRefusalReason({}, resolveTo(hidden))).not.toBeNull();
  });

  it("refuses before resolving the database URL in a deployment", () => {
    let resolved = false;
    const reason = seedRefusalReason({ VERCEL: "1" }, () => {
      resolved = true;
      return REMOTE_DATABASE_URL;
    });

    expect(reason).toBe("VERCEL is set");
    expect(resolved).toBe(false);
  });
});

describe("npm run db:seed production guard", () => {
  it.each(REFUSAL_CASES)("refuses and exits non-zero when $label", ({ env, reason }) => {
    const result = runSeed(env);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("Refusing to seed");
    expect(result.stderr).toContain(reason);
    expect(result.stderr).toContain("no undo");
    expect(result.stderr).toContain("admin panel");
  });

  it("refuses before opening a database connection", async () => {
    const connections: string[] = [];
    const server = createServer((socket) => {
      connections.push(socket.remoteAddress ?? "unknown");
      socket.destroy();
    });

    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });

    try {
      const address = server.address();
      if (address === null || typeof address === "string") {
        throw new Error("the counting server did not bind a TCP address");
      }
      const databaseUrl = `postgres://lenceria:lenceria@127.0.0.1:${address.port}/lenceria`;

      // The guard refuses on NODE_ENV, so the seed must exit without ever
      // dialling this URL. If it connected first, the counting server records it.
      const result = await runSeedAsync({ NODE_ENV: "production", DATABASE_URL: databaseUrl });

      // Let the event loop deliver a connection the kernel queued just before the
      // child exited, so the assertion cannot miss one.
      await new Promise<void>((resolve) => setTimeout(resolve, 50));

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toBe(`${PRODUCTION_REFUSAL_MESSAGE}\n`);
      expect(connections).toEqual([]);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

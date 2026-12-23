import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { migrationRefusalMessage, migrationRefusalReason } from "./migration-guard";

const GUARD_SCRIPT = fileURLToPath(new URL("./migration-guard.ts", import.meta.url));
const INDEX_MODULE_URL = pathToFileURL(
  fileURLToPath(new URL("./index.ts", import.meta.url)),
).href;

const LOCAL_DATABASE_URL = "postgres://lenceria:lenceria@localhost:5432/lenceria";
const LOOPBACK_DATABASE_URL = "postgres://lenceria:lenceria@127.0.0.1:5432/lenceria";
const IPV6_LOOPBACK_DATABASE_URL = "postgres://lenceria:lenceria@[::1]:5432/lenceria";
const DOCKER_DATABASE_URL = "postgres://lenceria:lenceria@db:5432/lenceria";
const FILE_ONLY_REMOTE_DATABASE_URL = "postgres://owner:secret@ep-file-only.invalid:5432/lenceria";
const EXPLICIT_REMOTE_DATABASE_URL = "postgres://owner:secret@ep-explicit.invalid:5432/lenceria";
const UNPARSEABLE_DATABASE_URL = "this is not a database URL";

/** The exact reason a file-only remote host produces. */
const FILE_ONLY_REMOTE_REASON =
  'the resolved database host "ep-file-only.invalid" is not a local development host';

type AllowedHostCase = [label: string, url: string];

const ALLOWED_HOST_CASES: AllowedHostCase[] = [
  ["localhost", LOCAL_DATABASE_URL],
  ["127.0.0.1", LOOPBACK_DATABASE_URL],
  ["::1", IPV6_LOOPBACK_DATABASE_URL],
  ["the docker db host", DOCKER_DATABASE_URL],
];

function resolveTo(url: string): () => string {
  return () => url;
}

describe("migrationRefusalReason", () => {
  it.each(ALLOWED_HOST_CASES)("allows a file-only %s database", (_label, url) => {
    expect(migrationRefusalReason(undefined, resolveTo(url))).toBeNull();
  });

  it("allows a remote database the operator named explicitly on the command line", () => {
    expect(
      migrationRefusalReason(EXPLICIT_REMOTE_DATABASE_URL, resolveTo(EXPLICIT_REMOTE_DATABASE_URL)),
    ).toBeNull();
  });

  it("refuses a remote database that came only from an environment file", () => {
    expect(migrationRefusalReason(undefined, resolveTo(FILE_ONLY_REMOTE_DATABASE_URL))).toBe(
      FILE_ONLY_REMOTE_REASON,
    );
  });

  it("refuses a file-only URL that does not parse as a URL", () => {
    expect(migrationRefusalReason(undefined, resolveTo(UNPARSEABLE_DATABASE_URL))).toBe(
      "the resolved database URL does not point at a local development host",
    );
  });

  it("refuses a file-only URL whose effective host is moved into the query string", () => {
    const hiddenRemote =
      "postgres://lenceria:lenceria@localhost:5432/lenceria?host=ep-file-only.invalid";
    expect(migrationRefusalReason(undefined, resolveTo(hiddenRemote))).not.toBeNull();
  });

  it("refuses a file-only URL whose effective host list includes a remote host", () => {
    const mixedList =
      "postgres://lenceria:lenceria@localhost:5432/lenceria?host=localhost,ep-list.invalid";
    expect(migrationRefusalReason(undefined, resolveTo(mixedList))).not.toBeNull();
  });

  it("allows a file-only URL whose effective host list is entirely local", () => {
    const localList =
      "postgres://lenceria:lenceria@localhost:5432/lenceria?host=LOCALHOST, 127.0.0.1";
    expect(migrationRefusalReason(undefined, resolveTo(localList))).toBeNull();
  });

  it("refuses a file-only URL whose host override is present but empty", () => {
    const emptyOverride = "postgres://lenceria:lenceria@localhost:5432/lenceria?host=";
    expect(migrationRefusalReason(undefined, resolveTo(emptyOverride))).not.toBeNull();
  });

  it("refuses a file-only URL whose host list is hidden after a fragment", () => {
    const hidden = "postgres://lenceria:lenceria@localhost#x,ep-fragment.invalid:5432/lenceria";
    expect(migrationRefusalReason(undefined, resolveTo(hidden))).not.toBeNull();
  });
});

describe("migrationRefusalMessage", () => {
  it("names the resolved host and the documented command form", () => {
    const message = migrationRefusalMessage(FILE_ONLY_REMOTE_REASON);

    expect(message).toContain(FILE_ONLY_REMOTE_REASON);
    expect(message).toContain('DATABASE_URL="<direct connection string>" npm run db:migrate');
  });
});

type GuardCaseEnv = {
  cwd: string;
  NODE_ENV: "test";
  DATABASE_URL?: string;
  VERCEL?: string;
};

type GuardRunResult = { status: number | null; stdout: string; stderr: string };

/** Runs the guard exactly as `npm run db:migrate` runs it. */
function runGuardAsync({ cwd, NODE_ENV, DATABASE_URL, VERCEL }: GuardCaseEnv): Promise<GuardRunResult> {
  return new Promise((resolve) => {
    // A value of `undefined` is omitted from the child environment, so a
    // variable the case does not name stays unset.
    const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV, DATABASE_URL, VERCEL };
    const child = spawn(process.execPath, [GUARD_SCRIPT], {
      cwd,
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

type CountingServer = { server: Server; connections: string[]; port: number };

/**
 * A TCP server on `host` that records every connection. A guard that opened a
 * connection to decide would show up here; a guard that decides from the URL
 * alone leaves it empty.
 */
async function startCountingServer(host: string): Promise<CountingServer> {
  const connections: string[] = [];
  const server = createServer((socket) => {
    connections.push(socket.remoteAddress ?? "unknown");
    socket.destroy();
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, host, resolve);
  });

  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("the counting server did not bind a TCP address");
  }

  return { server, connections, port: address.port };
}

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve) => server.close(() => resolve()));
}

/** Lets the event loop deliver a connection the kernel queued just before exit. */
function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 50));
}

describe("npm run db:migrate guard", () => {
  it("refuses a file-only remote host and opens no connection", async () => {
    // `127.0.0.2` is loopback on every supported platform but is not one of the
    // local development hosts, so it is remote to the guard and reachable to the
    // counter: a guard that connected to decide would be caught here.
    const remoteHost = "127.0.0.2";
    const { server, connections, port } = await startCountingServer(remoteHost);
    const dir = mkdtempSync(join(tmpdir(), "migration-guard-remote-"));

    try {
      writeFileSync(
        join(dir, ".env.test"),
        `DATABASE_URL=postgres://lenceria:lenceria@${remoteHost}:${port}/lenceria\n`,
      );

      const result = await runGuardAsync({
        cwd: dir,
        NODE_ENV: "test",
        DATABASE_URL: undefined,
        VERCEL: undefined,
      });
      await settle();

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toBe(
        `${migrationRefusalMessage(`the resolved database host "${remoteHost}" is not a local development host`)}\n`,
      );
      expect(connections).toEqual([]);
    } finally {
      await closeServer(server);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("refuses a file-only effective host moved into the query string and opens no connection", async () => {
    // The authority host is local, so only the `?host=` override makes this URL
    // remote to the driver. A guard that read the hostname would allow it.
    const { server, connections, port } = await startCountingServer("127.0.0.1");
    const dir = mkdtempSync(join(tmpdir(), "migration-guard-query-override-"));

    try {
      writeFileSync(
        join(dir, ".env.test"),
        `DATABASE_URL=postgres://lenceria:lenceria@127.0.0.1:${port}/lenceria?host=ep-file-only.invalid\n`,
      );

      const result = await runGuardAsync({
        cwd: dir,
        NODE_ENV: "test",
        DATABASE_URL: undefined,
        VERCEL: undefined,
      });
      await settle();

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      // The refusal names the effective host, not the local authority host.
      expect(result.stderr).toContain("ep-file-only.invalid");
      expect(connections).toEqual([]);
    } finally {
      await closeServer(server);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("allows a file-only local host without opening a connection", async () => {
    const localHost = "127.0.0.1";
    const { server, connections, port } = await startCountingServer(localHost);
    const dir = mkdtempSync(join(tmpdir(), "migration-guard-local-"));

    try {
      writeFileSync(
        join(dir, ".env.test"),
        `DATABASE_URL=postgres://lenceria:lenceria@${localHost}:${port}/lenceria\n`,
      );

      const result = await runGuardAsync({
        cwd: dir,
        NODE_ENV: "test",
        DATABASE_URL: undefined,
        VERCEL: undefined,
      });
      await settle();

      expect(result.status).toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toBe("");
      expect(connections).toEqual([]);
    } finally {
      await closeServer(server);
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

type NodeRunResult = { status: number | null; stdout: string; stderr: string };

/** Runs an inline ES module in a child process, returning its exit code and streams. */
function runNodeModule(code: string, cwd: string, env: NodeJS.ProcessEnv): Promise<NodeRunResult> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["--input-type=module", "-e", code], {
      cwd,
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

describe("src/db/index.ts environment isolation", () => {
  it("resolves the local host through the module alone and never loads an env file", async () => {
    const dir = mkdtempSync(join(tmpdir(), "db-module-env-"));

    try {
      // Bait: an env file only the leaky `@/db` module would read. The module
      // must ignore it, keep the local fallback and leave the invoking
      // environment untouched.
      writeFileSync(
        join(dir, ".env.local"),
        "DATABASE_URL=postgres://lenceria:lenceria@db-file-only.invalid:5432/lenceria\n",
      );

      const code = [
        `import { databaseUrl } from ${JSON.stringify(INDEX_MODULE_URL)};`,
        "console.log(JSON.stringify({",
        "  host: new URL(databaseUrl()).hostname,",
        "  envSet: Boolean(process.env.DATABASE_URL),",
        "}));",
      ].join("\n");

      const result = await runNodeModule(code, dir, {
        ...process.env,
        NODE_ENV: "development",
        DATABASE_URL: undefined,
        VERCEL: undefined,
      });
      expect(result.status).toBe(0);

      const observed = JSON.parse(result.stdout.trim()) as { host: string; envSet: boolean };
      expect(observed).toEqual({ host: "localhost", envSet: false });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

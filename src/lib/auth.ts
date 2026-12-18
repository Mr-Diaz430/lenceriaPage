import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

/**
 * Server-only guard (S10/S11): password hashes and the session secret are read
 * here and must never run in the browser. Next.js resolves `import "server-only"`
 * internally, but this project ships no extra dependency (S3), so the module
 * stops loudly instead of silently leaking into a browser bundle.
 */
if (typeof window !== "undefined") {
  throw new Error("src/lib/auth.ts is server-only and must not run on the client.");
}

/** Name of the http-only cookie that carries the signed session. */
export const SESSION_COOKIE_NAME = "admin_session";

/** Signed cookie lifetime: 30 days, matching `sessionCookieOptions`. */
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

/** The one account this shop has (S3): the owner. */
export const ADMIN_SESSION_SUBJECT = "owner";

/**
 * scrypt cost: a single interactive login on one instance (S3), so the defaults
 * stay modest while still memory-hard. Changing them is backward compatible:
 * the parameters travel inside each stored hash.
 */
const SCRYPT_N = 16_384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEY_BYTES = 64;
const SCRYPT_SALT_BYTES = 16;
const SCRYPT_PREFIX = "scrypt";

/**
 * Builds a self-describing password hash (S3):
 *
 *   `scrypt$<N>$<r>$<p>$<salt base64url>$<derived key base64url>`
 *
 * The parameters live inside the string, so a hash written today keeps verifying
 * after the defaults above change. The password itself is never part of it.
 */
export function hashPassword(password: string): string {
  const salt = randomBytes(SCRYPT_SALT_BYTES);
  const derived = scryptSync(password, salt, SCRYPT_KEY_BYTES, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });

  return [
    SCRYPT_PREFIX,
    SCRYPT_N,
    SCRYPT_R,
    SCRYPT_P,
    salt.toString("base64url"),
    derived.toString("base64url"),
  ].join("$");
}

type ParsedPasswordHash = {
  n: number;
  r: number;
  p: number;
  salt: Buffer;
  hash: Buffer;
};

/** Strict reader for the hash format above; any surprise returns `null`. */
function parsePasswordHash(storedHash: string): ParsedPasswordHash | null {
  const parts = storedHash.split("$");
  if (parts.length !== 6 || parts[0] !== SCRYPT_PREFIX) return null;

  const [, nRaw, rRaw, pRaw, saltRaw, hashRaw] = parts;
  const n = Number(nRaw);
  const r = Number(rRaw);
  const p = Number(pRaw);
  if (!Number.isInteger(n) || n < 2) return null;
  if (!Number.isInteger(r) || r < 1) return null;
  if (!Number.isInteger(p) || p < 1) return null;

  const salt = Buffer.from(saltRaw, "base64url");
  const hash = Buffer.from(hashRaw, "base64url");
  if (salt.length === 0 || hash.length === 0) return null;

  return { n, r, p, salt, hash };
}

/**
 * Verifies a password against a stored hash with a timing-safe comparison. A
 * malformed hash fails closed and never throws (S3): a broken environment value
 * denies access instead of crashing the request or skipping the check.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  try {
    const parsed = parsePasswordHash(storedHash);
    if (!parsed) return false;

    const candidate = scryptSync(password, parsed.salt, parsed.hash.length, {
      N: parsed.n,
      r: parsed.r,
      p: parsed.p,
    });

    return candidate.length === parsed.hash.length && timingSafeEqual(candidate, parsed.hash);
  } catch {
    return false;
  }
}

/** Compact signed session payload: the subject plus its expiry in epoch ms. */
export type SessionPayload = {
  sub: string;
  exp: number;
};

/**
 * Signs a session payload as `<payload base64url>.<hmac-sha256 base64url>` (S3).
 * The payload is compact JSON, base64url so the whole token is cookie-safe.
 */
export function signSession(payload: SessionPayload, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${signature}`;
}

/** Mints a fresh session for `subject`, expiring `SESSION_MAX_AGE_SECONDS` from `now`. */
export function createSessionToken(
  subject: string,
  secret: string,
  now: number = Date.now(),
): string {
  return signSession({ sub: subject, exp: now + SESSION_MAX_AGE_SECONDS * 1000 }, secret);
}

/**
 * Verifies a session token against `secret` with a timing-safe comparison of the
 * decoded signature, and rejects a tampered, malformed, differently-signed or
 * expired token by returning `null` (S3). Never throws on hostile input.
 */
export function verifySession(
  token: string | undefined,
  secret: string,
  now: number = Date.now(),
): SessionPayload | null {
  if (!token) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, signature] = parts;
  if (!body || !signature) return null;

  const expected = createHmac("sha256", secret).update(body).digest();
  const received = Buffer.from(signature, "base64url");
  if (received.length !== expected.length) return null;
  if (!timingSafeEqual(received, expected)) return null;

  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }

  if (typeof payload !== "object" || payload === null) return null;
  const { sub, exp } = payload as { sub?: unknown; exp?: unknown };
  if (typeof sub !== "string" || typeof exp !== "number" || !Number.isFinite(exp)) return null;
  if (exp <= now) return null;

  return { sub, exp };
}

/** The cookie attributes Next.js must apply when the session is written (S3). */
export type SessionCookieOptions = {
  httpOnly: true;
  path: "/";
  sameSite: "lax";
  secure: boolean;
  maxAge: number;
};

/**
 * Hardened session cookie: http-only, path `/`, sameSite lax, secure only in
 * production, and a 30-day max age.
 */
export function sessionCookieOptions(secure: boolean): SessionCookieOptions {
  return {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure,
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

/** A per-client failed-login throttle (S3): enough to blunt online guessing. */
export type LoginThrottle = {
  /** True while `key` already spent the whole attempt budget inside the window. */
  isBlocked: (key: string, now?: number) => boolean;
  /** Records one failed attempt for `key`. */
  recordFailure: (key: string, now?: number) => void;
  /** Forgets every attempt for `key` (called on a successful login). */
  clear: (key: string) => void;
};

export type LoginThrottleOptions = {
  limit?: number;
  windowMs?: number;
};

/**
 * In-memory sliding-window throttle. Defaults: 5 failed attempts per 15 minutes
 * per client. It is intentionally process-local (a single-instance deployment),
 * with an injectable clock so the behaviour is deterministic in tests.
 */
export function createLoginThrottle(options: LoginThrottleOptions = {}): LoginThrottle {
  const limit = options.limit ?? 5;
  const windowMs = options.windowMs ?? 15 * 60 * 1000;
  const failures = new Map<string, number[]>();

  function recent(key: string, now: number): number[] {
    const stamps = (failures.get(key) ?? []).filter((stamp) => now - stamp < windowMs);
    if (stamps.length > 0) failures.set(key, stamps);
    else failures.delete(key);
    return stamps;
  }

  return {
    isBlocked(key, now = Date.now()) {
      return recent(key, now).length >= limit;
    },
    recordFailure(key, now = Date.now()) {
      failures.set(key, [...recent(key, now), now]);
    },
    clear(key) {
      failures.delete(key);
    },
  };
}

/** Reads an environment variable or returns `null`; no secret is ever hardcoded (S10). */
function readEnv(name: string): string | null {
  const value = process.env[name]?.trim();
  return value ? value : null;
}

/** The scrypt hash of the owner password, or `null` when unset. */
export function readPasswordHash(): string | null {
  return readEnv("ADMIN_PASSWORD_HASH");
}

/** The HMAC secret that signs session cookies, or `null` when unset. */
export function readSessionSecret(): string | null {
  return readEnv("ADMIN_SESSION_SECRET");
}

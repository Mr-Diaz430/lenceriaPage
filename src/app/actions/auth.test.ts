import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Fail-closed coverage for the login server action (T25, S11, S19, S22).
 *
 * `src/lib/auth.ts` covers the primitives (hash verification, signed sessions);
 * this file drives the action through its public interface (`loginAction`) and
 * asserts the observable outcome of every refusal: the returned state, that no
 * session cookie is written, that the redirect never fires, and that the
 * throttle is not advanced or cleared. A regression that turned an outage, a
 * missing secret or a malformed hash into a granted session would fail here.
 *
 * The throttle is replaced at its module seam: `loginAction` only calls
 * `isBlocked` / `recordFailure` / `clear`, and the real throttle is already
 * proven (src/lib/login-throttle.test.ts) to surface store errors, so a
 * rejecting stub is exactly a database outage at the action's boundary.
 *
 * The exact copy of the messages is deliberately not asserted: whether the
 * outage message must be indistinguishable from the wrong-password message is
 * an open product decision the spec does not settle, so these tests only pin
 * that a non-empty error is returned.
 */

const navigation = vi.hoisted(() => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

const headerStore = vi.hoisted(() => ({
  get: vi.fn<(name: string) => string | null>(() => null),
}));

const cookieStore = vi.hoisted(() => ({
  set: vi.fn(),
}));

vi.mock("next/navigation", () => navigation);
vi.mock("next/headers", () => ({
  cookies: async () => cookieStore,
  headers: async () => headerStore,
}));

const throttle = vi.hoisted(() => ({
  isBlocked: vi.fn(),
  recordFailure: vi.fn(),
  clear: vi.fn(),
}));

vi.mock("@/lib/login-throttle", () => ({
  createLoginThrottle: () => throttle,
}));

import { ADMIN_SESSION_SUBJECT, SESSION_COOKIE_NAME, hashPassword, verifySession } from "@/lib/auth";
import { loginAction, type LoginState } from "./auth";

const SECRET = "secreto-de-prueba";
const CLIENT = "203.0.113.7";
const PASSWORD = "contraseña-correcta";
const PASSWORD_HASH = hashPassword(PASSWORD);

const ORIGINAL_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH;
const ORIGINAL_SESSION_SECRET = process.env.ADMIN_SESSION_SECRET;

function configureCredentials(): void {
  process.env.ADMIN_PASSWORD_HASH = PASSWORD_HASH;
  process.env.ADMIN_SESSION_SECRET = SECRET;
}

function form(password: string): FormData {
  const data = new FormData();
  data.set("password", password);
  return data;
}

/** Every refusal shares the same observable effects. */
function expectDenied(result: LoginState): void {
  expect(typeof result.error).toBe("string");
  expect(result.error).not.toBe("");
  expect(cookieStore.set).not.toHaveBeenCalled();
  expect(navigation.redirect).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.clearAllMocks();
  headerStore.get.mockReturnValue(CLIENT);
  throttle.isBlocked.mockResolvedValue(false);
  throttle.recordFailure.mockResolvedValue(undefined);
  throttle.clear.mockResolvedValue(undefined);
  configureCredentials();
});

afterEach(() => {
  if (ORIGINAL_PASSWORD_HASH === undefined) delete process.env.ADMIN_PASSWORD_HASH;
  else process.env.ADMIN_PASSWORD_HASH = ORIGINAL_PASSWORD_HASH;
  if (ORIGINAL_SESSION_SECRET === undefined) delete process.env.ADMIN_SESSION_SECRET;
  else process.env.ADMIN_SESSION_SECRET = ORIGINAL_SESSION_SECRET;
});

describe("loginAction — grants only a configured owner", () => {
  it("writes an owner-signed cookie and redirects for the correct password", async () => {
    await expect(loginAction({}, form(PASSWORD))).rejects.toThrow("NEXT_REDIRECT:/admin");

    expect(navigation.redirect).toHaveBeenCalledWith("/admin");
    expect(cookieStore.set).toHaveBeenCalledTimes(1);

    const [name, value] = cookieStore.set.mock.calls[0] as [string, string];
    expect(name).toBe(SESSION_COOKIE_NAME);
    expect(verifySession(value, SECRET)?.sub).toBe(ADMIN_SESSION_SUBJECT);

    expect(throttle.clear).toHaveBeenCalledWith(CLIENT);
    expect(throttle.recordFailure).not.toHaveBeenCalled();
  });
});

describe("loginAction — fails closed on credential problems", () => {
  it("denies a wrong password, records the failure and writes no session", async () => {
    const result = await loginAction({}, form("contraseña-incorrecta"));

    expectDenied(result);
    expect(throttle.recordFailure).toHaveBeenCalledWith(CLIENT, expect.any(Number));
    expect(throttle.clear).not.toHaveBeenCalled();
  });

  it("denies when the password hash is missing, without writing a session", async () => {
    delete process.env.ADMIN_PASSWORD_HASH;

    const result = await loginAction({}, form(PASSWORD));

    expectDenied(result);
    expect(throttle.recordFailure).toHaveBeenCalledWith(CLIENT, expect.any(Number));
  });

  it("denies when the session secret is missing, without writing a session", async () => {
    delete process.env.ADMIN_SESSION_SECRET;

    const result = await loginAction({}, form(PASSWORD));

    expectDenied(result);
    expect(throttle.recordFailure).toHaveBeenCalledWith(CLIENT, expect.any(Number));
  });

  it("denies when the password hash is malformed, without writing a session", async () => {
    process.env.ADMIN_PASSWORD_HASH = "no-es-un-hash";

    const result = await loginAction({}, form(PASSWORD));

    expectDenied(result);
    expect(throttle.recordFailure).toHaveBeenCalledWith(CLIENT, expect.any(Number));
  });
});

describe("loginAction — fails closed on a throttle outage", () => {
  it("denies when the throttle check cannot reach the database", async () => {
    throttle.isBlocked.mockRejectedValue(new Error("base de datos no disponible"));

    const result = await loginAction({}, form(PASSWORD));

    expectDenied(result);
    expect(throttle.recordFailure).not.toHaveBeenCalled();
    expect(throttle.clear).not.toHaveBeenCalled();
  });

  it("denies when the failed attempt cannot be stored, leaving the counter untouched", async () => {
    throttle.recordFailure.mockRejectedValue(new Error("base de datos no disponible"));

    const result = await loginAction({}, form("contraseña-incorrecta"));

    expectDenied(result);
    // The write was attempted and rejected: the stored counter never advanced,
    // and a refused attempt must not clear another client's budget either.
    expect(throttle.recordFailure).toHaveBeenCalledWith(CLIENT, expect.any(Number));
    expect(throttle.clear).not.toHaveBeenCalled();
  });

  it("denies an already blocked client without recording or granting", async () => {
    throttle.isBlocked.mockResolvedValue(true);

    const result = await loginAction({}, form(PASSWORD));

    expectDenied(result);
    expect(throttle.recordFailure).not.toHaveBeenCalled();
    expect(throttle.clear).not.toHaveBeenCalled();
  });
});

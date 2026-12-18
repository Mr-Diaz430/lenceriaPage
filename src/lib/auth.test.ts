import { describe, expect, it } from "vitest";
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  createLoginThrottle,
  createSessionToken,
  hashPassword,
  sessionCookieOptions,
  signSession,
  verifyPassword,
  verifySession,
} from "./auth";

const SECRET = "test-secret-uno";
const OTHER_SECRET = "test-secret-dos";

describe("hashPassword / verifyPassword", () => {
  it("roundtrips a password and stores a self-describing hash, never the password", () => {
    const hash = hashPassword("prueba1234");

    expect(hash).not.toContain("prueba1234");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("prueba1234", hash)).toBe(true);
  });

  it("rejects a wrong password", () => {
    const hash = hashPassword("prueba1234");

    expect(verifyPassword("otra-cosa", hash)).toBe(false);
  });

  it("fails closed without throwing on a malformed hash", () => {
    expect(() => verifyPassword("prueba1234", "no-es-un-hash")).not.toThrow();
    expect(verifyPassword("prueba1234", "no-es-un-hash")).toBe(false);
    expect(verifyPassword("prueba1234", "scrypt$0$0$0$aaaa$bbbb")).toBe(false);
    expect(verifyPassword("prueba1234", "scrypt$16384$8$1$aaaa")).toBe(false);
  });
});

describe("session tokens", () => {
  it("accepts a valid cookie and keeps its subject", () => {
    const token = createSessionToken("owner", SECRET);

    expect(verifySession(token, SECRET)?.sub).toBe("owner");
  });

  it("rejects a tampered payload", () => {
    const token = createSessionToken("owner", SECRET);
    const [body, signature] = token.split(".");
    const tamperedBody = Buffer.from(
      JSON.stringify({ sub: "intruso", exp: Date.now() + 60_000 }),
    ).toString("base64url");

    expect(verifySession(`${tamperedBody}.${signature}`, SECRET)).toBeNull();
    expect(verifySession(`${body}x.${signature}`, SECRET)).toBeNull();
  });

  it("rejects a tampered signature", () => {
    const token = createSessionToken("owner", SECRET);
    const [body, signature] = token.split(".");
    const tamperedSignature = (signature.startsWith("A") ? "B" : "A") + signature.slice(1);

    expect(verifySession(`${body}.${tamperedSignature}`, SECRET)).toBeNull();
    expect(verifySession(`${body}.${signature}sufijo`, SECRET)).toBeNull();
  });

  it("rejects an expired session", () => {
    const token = signSession({ sub: "owner", exp: 1_000 }, SECRET);

    expect(verifySession(token, SECRET, 2_000)).toBeNull();
    expect(verifySession(token, SECRET, 999)?.sub).toBe("owner");
  });

  it("rejects a cookie signed with a different secret", () => {
    const token = createSessionToken("owner", SECRET);

    expect(verifySession(token, OTHER_SECRET)).toBeNull();
  });

  it("rejects malformed tokens without throwing", () => {
    expect(verifySession(undefined, SECRET)).toBeNull();
    expect(verifySession("", SECRET)).toBeNull();
    expect(verifySession("solo-un-pedazo", SECRET)).toBeNull();
    expect(verifySession("aa.bb.cc", SECRET)).toBeNull();
  });
});

describe("sessionCookieOptions", () => {
  it("hardens the cookie with the documented attributes", () => {
    expect(sessionCookieOptions(false)).toEqual({
      httpOnly: true,
      path: "/",
      sameSite: "lax",
      secure: false,
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
    expect(SESSION_COOKIE_NAME).toBe("admin_session");
    expect(SESSION_MAX_AGE_SECONDS).toBe(60 * 60 * 24 * 30);
  });

  it("marks the cookie secure only in production", () => {
    expect(sessionCookieOptions(true).secure).toBe(true);
    expect(sessionCookieOptions(false).secure).toBe(false);
  });
});

describe("createLoginThrottle", () => {
  it("blocks a client after the failed-attempt limit inside the window", () => {
    const throttle = createLoginThrottle({ limit: 2, windowMs: 1_000 });

    expect(throttle.isBlocked("client", 0)).toBe(false);
    throttle.recordFailure("client", 0);
    expect(throttle.isBlocked("client", 10)).toBe(false);
    throttle.recordFailure("client", 20);
    expect(throttle.isBlocked("client", 30)).toBe(true);
  });

  it("forgets attempts older than the window", () => {
    const throttle = createLoginThrottle({ limit: 1, windowMs: 1_000 });

    throttle.recordFailure("client", 0);
    expect(throttle.isBlocked("client", 500)).toBe(true);
    expect(throttle.isBlocked("client", 1_500)).toBe(false);
  });

  it("tracks each client separately and clears on success", () => {
    const throttle = createLoginThrottle({ limit: 1, windowMs: 1_000 });

    throttle.recordFailure("a", 0);
    expect(throttle.isBlocked("b", 0)).toBe(false);
    throttle.clear("a");
    expect(throttle.isBlocked("a", 0)).toBe(false);
  });
});

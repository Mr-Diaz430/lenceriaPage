"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  ADMIN_SESSION_SUBJECT,
  SESSION_COOKIE_NAME,
  createLoginThrottle,
  createSessionToken,
  readPasswordHash,
  readSessionSecret,
  sessionCookieOptions,
  verifyPassword,
} from "@/lib/auth";

/** Result the login form renders: one clear message, never per-field detail (S3). */
export type LoginState = {
  error?: string;
};

/** The same message for a wrong password and an unconfigured account. */
const GENERIC_ERROR = "No pudimos entrar. Revisá la contraseña e intentá de nuevo.";
const THROTTLE_ERROR = "Demasiados intentos seguidos. Probá de nuevo en unos minutos.";

/**
 * Process-local throttle (S3): 5 failed attempts per 15 minutes per client. A
 * single-instance deployment is the target, so in-memory is enough.
 */
const loginThrottle = createLoginThrottle();

/** Rate-limits by client address; the proxy in front sets `x-forwarded-for`. */
async function clientKey(): Promise<string> {
  const headerStore = await headers();
  const forwarded = headerStore.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "local";
}

/**
 * Single-account login (S3). On success it writes the signed http-only session
 * cookie and redirects to the panel; on failure it returns one generic message.
 */
export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const key = await clientKey();
  const now = Date.now();

  if (loginThrottle.isBlocked(key, now)) {
    return { error: THROTTLE_ERROR };
  }

  const password = String(formData.get("password") ?? "");
  const passwordHash = readPasswordHash();
  const sessionSecret = readSessionSecret();
  const configured = passwordHash !== null && sessionSecret !== null;

  if (!configured || !verifyPassword(password, passwordHash)) {
    loginThrottle.recordFailure(key, now);
    return { error: GENERIC_ERROR };
  }

  loginThrottle.clear(key);

  const cookieStore = await cookies();
  cookieStore.set(
    SESSION_COOKIE_NAME,
    createSessionToken(ADMIN_SESSION_SUBJECT, sessionSecret),
    sessionCookieOptions(process.env.NODE_ENV === "production"),
  );

  redirect("/admin");
}

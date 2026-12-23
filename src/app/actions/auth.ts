"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  ADMIN_SESSION_SUBJECT,
  SESSION_COOKIE_NAME,
  createSessionToken,
  readPasswordHash,
  readSessionSecret,
  sessionCookieOptions,
  verifyPassword,
} from "@/lib/auth";
import { createLoginThrottle } from "@/lib/login-throttle";

/** Result the login form renders: one clear message, never per-field detail (S3). */
export type LoginState = {
  error?: string;
};

/** The same message for a wrong password and an unconfigured account. */
const GENERIC_ERROR = "No pudimos entrar. Revisá la contraseña e intentá de nuevo.";
const THROTTLE_ERROR = "Demasiados intentos seguidos. Probá de nuevo en unos minutos.";
const THROTTLE_UNAVAILABLE_ERROR =
  "No pudimos verificar el intento ahora. Probá de nuevo en unos minutos.";

/**
 * Database-backed throttle (S19): 5 failed attempts per 15 minutes per client,
 * shared by every serverless instance. A database failure refuses the attempt
 * (fail closed) instead of turning an outage into an open door.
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

  try {
    if (await loginThrottle.isBlocked(key, now)) {
      return { error: THROTTLE_ERROR };
    }
  } catch (error) {
    console.error("No se pudo consultar el límite de intentos de acceso", error);
    return { error: THROTTLE_UNAVAILABLE_ERROR };
  }

  const password = String(formData.get("password") ?? "");
  const passwordHash = readPasswordHash();
  const sessionSecret = readSessionSecret();
  const configured = passwordHash !== null && sessionSecret !== null;

  if (!configured || !verifyPassword(password, passwordHash)) {
    try {
      await loginThrottle.recordFailure(key, now);
    } catch (error) {
      console.error("No se pudo registrar el intento de acceso fallido", error);
      return { error: THROTTLE_UNAVAILABLE_ERROR };
    }
    return { error: GENERIC_ERROR };
  }

  await loginThrottle.clear(key);

  const cookieStore = await cookies();
  cookieStore.set(
    SESSION_COOKIE_NAME,
    createSessionToken(ADMIN_SESSION_SUBJECT, sessionSecret),
    sessionCookieOptions(process.env.NODE_ENV === "production"),
  );

  redirect("/admin");
}

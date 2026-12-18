"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE_NAME } from "@/lib/auth";

/**
 * "Salir" (T3): clears the signed session cookie and sends the owner back to the
 * login form. Lives in a Server Action module so the button stays a plain form
 * that also works before JavaScript loads.
 */
export async function logoutAction(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE_NAME);
  redirect("/admin/login");
}

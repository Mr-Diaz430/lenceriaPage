"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { SESSION_COOKIE_NAME, readSessionSecret, verifySession } from "@/lib/auth";
import {
  createSettingsStore,
  validateSettingsWrite,
  type SettingsFieldErrors,
} from "@/lib/settings";

/** What the settings form shows after a submit. */
export type SettingsFormState = {
  errors?: SettingsFieldErrors;
  ok?: boolean;
};

/**
 * Every action re-checks the session (S3). A Server Action is reachable by a
 * direct POST, so the panel layout's guard is not enough.
 */
async function requireAdmin(): Promise<void> {
  const secret = readSessionSecret();
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!secret || !verifySession(token, secret)) redirect("/admin/login");
}

function readText(formData: FormData, name: string): string | undefined {
  const value = formData.get(name);
  return typeof value === "string" ? value : undefined;
}

/**
 * Guarda los datos de la tienda (T8, S5): nombre, WhatsApp y los dos textos.
 * Valida primero, después upserta una fila por clave; una clave que no vino en
 * el formulario se deja como estaba en vez de romper.
 */
export async function saveSettingsAction(
  _prev: SettingsFormState,
  formData: FormData,
): Promise<SettingsFormState> {
  await requireAdmin();

  const parsed = validateSettingsWrite({
    siteName: readText(formData, "siteName"),
    whatsappNumber: readText(formData, "whatsappNumber"),
    aboutText: readText(formData, "aboutText"),
    shippingText: readText(formData, "shippingText"),
  });
  if (!parsed.ok) return { errors: parsed.errors };

  await createSettingsStore(getDb()).save(parsed.value);

  revalidatePath("/admin/ajustes");
  return { ok: true };
}

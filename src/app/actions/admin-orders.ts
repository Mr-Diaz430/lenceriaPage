"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { SESSION_COOKIE_NAME, readSessionSecret, verifySession } from "@/lib/auth";
import { createAdminOrderStore, validateOrderStatusPayload } from "@/lib/admin-orders";

/** What the status control shows after a submit. */
export type OrderStatusState = {
  ok?: boolean;
  error?: string;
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

/**
 * Changes one order's status (T6, S6). The payload is validated before any
 * write, an unknown status is rejected with a clear message, and the update is
 * scoped by order code so no other row is ever rewritten. There is no delete
 * here: cancelling is just another status (L3-f).
 */
export async function changeOrderStatusAction(
  _prev: OrderStatusState,
  formData: FormData,
): Promise<OrderStatusState> {
  await requireAdmin();

  const parsed = validateOrderStatusPayload({
    code: formData.get("code"),
    status: formData.get("status"),
  });
  if (!parsed.ok) return { error: parsed.message };

  const store = createAdminOrderStore(getDb());
  const result = await store.updateStatus(parsed.value.code, parsed.value.status);
  if (!result.ok) return { error: result.message };

  revalidatePath("/admin/pedidos");
  revalidatePath(`/admin/pedidos/${parsed.value.code}`);
  return { ok: true };
}

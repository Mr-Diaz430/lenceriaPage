import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin/AdminNav";
import { LogoutButton } from "@/components/admin/LogoutButton";
import { SESSION_COOKIE_NAME, readSessionSecret, verifySession } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

/**
 * Renders per request because it reads the session cookie.
 */
export const dynamic = "force-dynamic";

/**
 * Guard for everything inside the `(panel)` group (S3): without a valid,
 * unexpired session it redirects to the login form. `/admin/login` sits outside
 * this group, so it stays reachable while unauthenticated.
 */
export default async function AdminPanelLayout({ children }: { children: ReactNode }) {
  const sessionSecret = readSessionSecret();
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;

  if (!sessionSecret || !verifySession(token, sessionSecret)) {
    redirect("/admin/login");
  }

  const settings = await getSettings();

  return (
    <div className="flex min-h-dvh flex-col bg-bone">
      <header className="sticky top-0 z-40 border-b border-line/60 bg-bone/90 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-2xl items-center gap-3 px-4">
          <Link href="/admin" className="font-display text-xl whitespace-nowrap text-ink">
            {settings.siteName}
          </Link>
          <span className="eyebrow">Panel</span>
          <LogoutButton />
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-6 pb-28">{children}</main>

      <AdminNav />
    </div>
  );
}

import type { Metadata } from "next";
import { LoginForm } from "@/components/admin/LoginForm";
import { Container } from "@/components/ui/Container";

export const metadata: Metadata = {
  title: "Entrar al panel",
  robots: { index: false, follow: false },
};

/**
 * The only `/admin` route reachable without a session. It lives outside the
 * `(panel)` route group so the guard there never fences it off (S3).
 */
export default function AdminLoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-cream px-4 py-12">
      <Container className="max-w-sm">
        <div className="rounded-3xl border border-line bg-white/80 p-6 shadow-soft sm:p-8">
          <h1 className="text-2xl">Panel de la tienda</h1>
          <p className="mt-2 text-sm text-ink-soft">
            Escribí tu contraseña para entrar a administrar la tienda.
          </p>
          <div className="mt-6">
            <LoginForm />
          </div>
        </div>
      </Container>
    </main>
  );
}

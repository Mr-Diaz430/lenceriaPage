import type { ReactNode } from "react";
import { CartProvider } from "@/components/cart/CartProvider";
import { Footer } from "@/components/store/Footer";
import { Header } from "@/components/store/Header";

/**
 * Storefront pages read stock and prices, so they render per request instead of
 * being frozen into the build output.
 */
export const dynamic = "force-dynamic";

export default function StoreLayout({ children }: { children: ReactNode }) {
  return (
    <CartProvider>
      <Header />
      <main className="flex-1">{children}</main>
      <Footer />
    </CartProvider>
  );
}

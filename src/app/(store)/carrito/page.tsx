import type { Metadata } from "next";
import { CartView } from "@/components/cart/CartView";
import { Container } from "@/components/ui/Container";

export const metadata: Metadata = { title: "Tu carrito" };

export default function CartPage() {
  return (
    <Container className="py-10">
      <h1 className="font-display text-3xl text-ink sm:text-4xl">Tu carrito</h1>
      <div className="mt-8">
        <CartView />
      </div>
    </Container>
  );
}

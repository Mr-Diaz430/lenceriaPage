import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { Container } from "@/components/ui/Container";

export const metadata = { title: "Terminar el pedido" };

export default function CheckoutPage() {
  return (
    <Container className="py-10">
      <header className="mx-auto max-w-xl space-y-2">
        <p className="eyebrow">Último paso</p>
        <h1 className="font-display text-3xl text-ink sm:text-4xl">Terminar el pedido</h1>
        <p className="text-sm text-ink-soft">
          Dejanos tus datos y te contactamos por WhatsApp para confirmar el pago y la entrega.
        </p>
      </header>

      <div className="mx-auto mt-8 max-w-xl">
        <CheckoutForm />
      </div>
    </Container>
  );
}

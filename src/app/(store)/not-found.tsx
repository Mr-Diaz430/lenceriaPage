import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";

export default function StoreNotFound() {
  return (
    <Container className="py-20 text-center">
      <p className="eyebrow">Página no encontrada</p>
      <h1 className="mt-3 font-display text-3xl text-ink sm:text-4xl">
        No encontramos esta página
      </h1>
      <p className="mx-auto mt-3 max-w-sm text-sm text-ink-soft">
        Puede que el producto ya no esté publicado. Mirá el catálogo completo.
      </p>
      <div className="mt-8 flex justify-center">
        <Link href="/" className={buttonClass("primary", "lg")}>
          Volver a la tienda
        </Link>
      </div>
    </Container>
  );
}

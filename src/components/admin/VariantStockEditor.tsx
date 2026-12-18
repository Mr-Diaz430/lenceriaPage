"use client";

import { useActionState, useState, useTransition } from "react";
import {
  removeVariantAction,
  upsertVariantAction,
  type VariantFormState,
} from "@/app/actions/admin-products";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import {
  LOW_STOCK_THRESHOLD,
  classifyStock,
  hasDuplicateVariant,
  validateStock,
  type AdminProductVariant,
} from "@/lib/admin-products";

const INITIAL_STATE: VariantFormState = {};

type Notice = { tone: "error" | "warn" | "paused"; text: string };

/** Every visible warning a stock value earns, in the order she reads them (S2). */
function stockNotices(stock: number | null, isActive: boolean, duplicate: boolean): Notice[] {
  const notices: Notice[] = [];

  if (stock === null) {
    notices.push({ tone: "error", text: "Poné una cantidad entre 0 y 999." });
  } else {
    const level = classifyStock(stock);
    if (level === "empty") {
      notices.push({ tone: "error", text: "Sin stock: no se puede comprar." });
    } else if (level === "low") {
      notices.push({ tone: "warn", text: `Queda poco stock (${LOW_STOCK_THRESHOLD} o menos).` });
    }
  }

  if (!isActive) {
    notices.push({
      tone: "paused",
      text: "Pausado: no se muestra en la tienda, aunque tenga stock.",
    });
  }

  if (duplicate) {
    notices.push({ tone: "error", text: "Ya tenés un talle con ese color." });
  }

  return notices;
}

const NOTICE_CLASS: Record<Notice["tone"], string> = {
  error: "text-rose-deep",
  warn: "text-gold",
  paused: "text-ink-soft",
};

function NoticeList({ notices }: { notices: Notice[] }) {
  if (notices.length === 0) return null;
  return (
    <ul className="space-y-1 text-sm">
      {notices.map((notice) => (
        <li key={notice.text} className={NOTICE_CLASS[notice.tone]}>
          {notice.text}
        </li>
      ))}
    </ul>
  );
}

/** One saved size+color: its quantity, its switch, and the remove button. */
function VariantRow({
  productId,
  variant,
  siblings,
}: {
  productId: number;
  variant: AdminProductVariant;
  siblings: AdminProductVariant[];
}) {
  const [state, formAction, pending] = useActionState(upsertVariantAction, INITIAL_STATE);
  const [size, setSize] = useState(variant.size);
  const [color, setColor] = useState(variant.color ?? "");
  const [stock, setStock] = useState(String(variant.stock));
  const [isActive, setIsActive] = useState(variant.isActive);

  const errors = state.errors ?? {};
  const duplicate = hasDuplicateVariant(
    { size, color },
    siblings.filter((sibling) => sibling.id !== variant.id),
  );
  const notices = stockNotices(validateStock(stock), isActive, duplicate);

  return (
    <form
      action={formAction}
      className="space-y-4 rounded-3xl border border-line bg-white/70 p-4"
    >
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="variantId" value={variant.id} />

      <div className="grid grid-cols-2 gap-3">
        <Field id={`size-${variant.id}`} label="Talle" error={errors.size}>
          <Input
            id={`size-${variant.id}`}
            name="size"
            value={size}
            onChange={(event) => setSize(event.target.value)}
            autoComplete="off"
            className="h-14"
          />
        </Field>
        <Field id={`color-${variant.id}`} label="Color (opcional)" error={errors.color}>
          <Input
            id={`color-${variant.id}`}
            name="color"
            value={color}
            onChange={(event) => setColor(event.target.value)}
            autoComplete="off"
            className="h-14"
          />
        </Field>
      </div>

      <Field
        id={`stock-${variant.id}`}
        label="Cantidad"
        hint="Cuántas unidades tenés de este talle."
        error={errors.stock}
      >
        <Input
          id={`stock-${variant.id}`}
          name="stock"
          type="number"
          min={0}
          max={999}
          step={1}
          inputMode="numeric"
          value={stock}
          onChange={(event) => setStock(event.target.value)}
          className="h-14"
        />
      </Field>

      <label
        htmlFor={`active-${variant.id}`}
        className="flex items-center gap-3 rounded-2xl bg-cream/60 px-4 py-3"
      >
        <input
          id={`active-${variant.id}`}
          name="isActive"
          type="checkbox"
          checked={isActive}
          onChange={(event) => setIsActive(event.target.checked)}
          className="size-6 accent-gold"
        />
        <span className="text-sm text-ink">Mostrar este talle en la tienda</span>
      </label>

      <NoticeList notices={notices} />

      {errors.form ? (
        <p role="alert" className="text-sm text-rose-deep">
          {errors.form}
        </p>
      ) : null}

      <div className="flex gap-2">
        <Button type="submit" size="md" className="flex-1" disabled={pending}>
          {pending ? "Guardando…" : "Guardar talle"}
        </Button>
        <Button
          type="submit"
          formAction={removeVariantAction}
          variant="ghost"
          size="md"
          onClick={(event) => {
            if (!window.confirm("¿Quitar este talle del producto?")) event.preventDefault();
          }}
        >
          Quitar
        </Button>
      </div>
    </form>
  );
}

/** Adds a new size+color to an existing product. */
function AddVariantForm({
  productId,
  variants,
}: {
  productId: number;
  variants: AdminProductVariant[];
}) {
  const [state, setState] = useState<VariantFormState>(INITIAL_STATE);
  const [pending, startTransition] = useTransition();
  const [size, setSize] = useState("");
  const [color, setColor] = useState("");
  const [stock, setStock] = useState("0");
  const [isActive, setIsActive] = useState(true);

  const errors = state.errors ?? {};
  const duplicate = size.trim().length > 0 && hasDuplicateVariant({ size, color }, variants);
  const notices = stockNotices(validateStock(stock), isActive, duplicate);

  function handleSubmit(formData: FormData): void {
    startTransition(async () => {
      const result = await upsertVariantAction(INITIAL_STATE, formData);
      setState(result);
      if (result.ok) {
        setSize("");
        setColor("");
        setStock("0");
        setIsActive(true);
      }
    });
  }

  return (
    <form action={handleSubmit} className="space-y-4 rounded-3xl border border-dashed border-line bg-cream/40 p-4">
      <input type="hidden" name="productId" value={productId} />
      <h3 className="text-lg text-ink">Agregar un talle</h3>

      <div className="grid grid-cols-2 gap-3">
        <Field id="new-size" label="Talle" error={errors.size}>
          <Input
            id="new-size"
            name="size"
            value={size}
            onChange={(event) => setSize(event.target.value)}
            placeholder="M"
            autoComplete="off"
            className="h-14"
          />
        </Field>
        <Field id="new-color" label="Color (opcional)" error={errors.color}>
          <Input
            id="new-color"
            name="color"
            value={color}
            onChange={(event) => setColor(event.target.value)}
            placeholder="Rosa"
            autoComplete="off"
            className="h-14"
          />
        </Field>
      </div>

      <Field id="new-stock" label="Cantidad" error={errors.stock}>
        <Input
          id="new-stock"
          name="stock"
          type="number"
          min={0}
          max={999}
          step={1}
          inputMode="numeric"
          value={stock}
          onChange={(event) => setStock(event.target.value)}
          className="h-14"
        />
      </Field>

      <label htmlFor="new-active" className="flex items-center gap-3 rounded-2xl bg-white/70 px-4 py-3">
        <input
          id="new-active"
          name="isActive"
          type="checkbox"
          checked={isActive}
          onChange={(event) => setIsActive(event.target.checked)}
          className="size-6 accent-gold"
        />
        <span className="text-sm text-ink">Mostrar este talle en la tienda</span>
      </label>

      <NoticeList notices={notices} />

      {errors.form ? (
        <p role="alert" className="text-sm text-rose-deep">
          {errors.form}
        </p>
      ) : null}

      {state.ok ? (
        <p role="status" className="text-sm text-gold">
          Talle agregado.
        </p>
      ) : null}

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Agregando…" : "Agregar talle"}
      </Button>
    </form>
  );
}

/**
 * The variant matrix (T4, S2): quantity, pause switch and the low-stock warning.
 * Stock is whatever the owner types; it is never computed from orders and never
 * decremented here (L3-e).
 */
export function VariantStockEditor({
  productId,
  variants,
}: {
  productId: number;
  variants: AdminProductVariant[];
}) {
  return (
    <section className="space-y-4">
      <header className="space-y-2">
        <h2 className="text-2xl">Talles y stock</h2>
        <p className="text-sm text-ink-soft">
          Escribí cuántas unidades tenés de cada talle. Si pausás un talle, deja de verse en la
          tienda aunque todavía tengas stock.
        </p>
      </header>

      {variants.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-line bg-white/50 px-4 py-8 text-center text-sm text-ink-soft">
          Todavía no cargaste talles. Agregá el primero acá abajo.
        </p>
      ) : (
        <ul className="space-y-4">
          {variants.map((variant) => (
            <li key={variant.id}>
              <VariantRow productId={productId} variant={variant} siblings={variants} />
            </li>
          ))}
        </ul>
      )}

      <AddVariantForm productId={productId} variants={variants} />
    </section>
  );
}

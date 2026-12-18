"use client";

import { useActionState, useState } from "react";
import {
  createProductAction,
  updateProductAction,
  type ProductFormState,
} from "@/app/actions/admin-products";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { centsToPesoText, slugify, type AdminProductDetail } from "@/lib/admin-products";

const INITIAL_STATE: ProductFormState = {};

const SELECT_CLASS =
  "h-14 w-full rounded-2xl border border-line bg-white/70 px-4 text-base text-ink focus:border-gold focus:outline-none";

export type CategoryOption = { id: number; name: string };

/**
 * Carga y edición de un producto (S1, T4). Un solo formulario para las dos
 * pantallas y palabras cotidianas: nombre, enlace, categoría, descripción,
 * precio en pesos y si se publica. Los talles se cargan abajo, uno por uno.
 */
export function ProductForm({
  mode,
  product,
  categories,
}: {
  mode: "create" | "edit";
  product?: AdminProductDetail;
  categories: CategoryOption[];
}) {
  const action = mode === "create" ? createProductAction : updateProductAction;
  const [state, formAction, pending] = useActionState(action, INITIAL_STATE);

  const [name, setName] = useState(product?.name ?? "");
  const [slug, setSlug] = useState(product?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(mode === "edit");

  const errors = state.errors ?? {};

  return (
    <form action={formAction} className="space-y-6">
      {mode === "edit" && product ? (
        <input type="hidden" name="productId" value={product.id} />
      ) : null}

      <Field
        id="name"
        label="Nombre del producto"
        hint="Como querés que lo vean tus clientas."
        error={errors.name}
      >
        <Input
          id="name"
          name="name"
          value={name}
          onChange={(event) => {
            const value = event.target.value;
            setName(value);
            if (!slugTouched) setSlug(slugify(value));
          }}
          autoComplete="off"
          required
          className="h-14"
        />
      </Field>

      <Field
        id="slug"
        label="Enlace"
        hint="Se completa solo con el nombre. Podés cambiarlo si querés."
        error={errors.slug}
      >
        <Input
          id="slug"
          name="slug"
          value={slug}
          onChange={(event) => {
            setSlug(event.target.value);
            setSlugTouched(true);
          }}
          autoComplete="off"
          className="h-14"
        />
      </Field>

      <Field id="categoryId" label="Categoría" error={errors.categoryId}>
        <select
          id="categoryId"
          name="categoryId"
          required
          defaultValue={product ? String(product.categoryId) : ""}
          className={SELECT_CLASS}
        >
          <option value="" disabled>
            Elegí una categoría
          </option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </Field>

      <Field
        id="description"
        label="Descripción"
        hint="Contá de qué está hecho y cómo queda."
        error={errors.description}
      >
        <Textarea
          id="description"
          name="description"
          defaultValue={product?.description ?? ""}
        />
      </Field>

      <Field
        id="priceText"
        label="Precio"
        hint="En pesos, por ejemplo 12.500."
        error={errors.priceText}
      >
        <Input
          id="priceText"
          name="priceText"
          defaultValue={product ? centsToPesoText(product.priceCents) : ""}
          inputMode="decimal"
          required
          className="h-14"
        />
      </Field>

      <Field id="status" label="¿Se muestra en la tienda?" error={errors.status}>
        <select
          id="status"
          name="status"
          defaultValue={product?.status ?? "draft"}
          className={SELECT_CLASS}
        >
          {product?.status === "archived" ? (
            <option value="archived">Archivado (no se ve)</option>
          ) : null}
          <option value="draft">Todavía no (borrador)</option>
          <option value="active">Sí, publicarlo</option>
        </select>
      </Field>

      {errors.form ? (
        <p role="alert" className="rounded-2xl bg-blush px-4 py-3 text-sm text-rose-deep">
          {errors.form}
        </p>
      ) : null}

      {state.ok ? (
        <p role="status" className="rounded-2xl bg-cream px-4 py-3 text-sm text-ink-soft">
          Guardamos los cambios.
        </p>
      ) : null}

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Guardando…" : mode === "create" ? "Guardar producto" : "Guardar cambios"}
      </Button>
    </form>
  );
}

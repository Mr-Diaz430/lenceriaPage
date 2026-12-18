"use client";

import { useActionState, useState } from "react";
import {
  createCategoryAction,
  type CategoryFormState,
} from "@/app/actions/admin-categories";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { categorySlug } from "@/lib/categories";

const INITIAL_STATE: CategoryFormState = {};

/**
 * Agregar una categoría (T4): nombre y enlace público, con palabras cotidianas.
 * El enlace se completa solo con el nombre y se puede cambiar si hace falta. Un
 * enlace ya usado vuelve como error del campo, así la dueña lo corrige y reintenta.
 */
export function CategoryCreateForm() {
  const [state, formAction, pending] = useActionState(createCategoryAction, INITIAL_STATE);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);

  const errors = state.errors ?? {};

  return (
    <form action={formAction} className="space-y-4">
      <Field
        id="new-category-name"
        label="Nombre de la categoría"
        hint="Por ejemplo: Conjuntos."
        error={errors.name}
      >
        <Input
          id="new-category-name"
          name="name"
          value={name}
          onChange={(event) => {
            const value = event.target.value;
            setName(value);
            if (!slugTouched) setSlug(categorySlug(value));
          }}
          autoComplete="off"
          required
          className="h-14"
        />
      </Field>

      <Field
        id="new-category-slug"
        label="Enlace público"
        hint="Se completa solo. Podés cambiarlo si querés."
        error={errors.slug}
      >
        <Input
          id="new-category-slug"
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

      {errors.form ? (
        <p role="alert" className="rounded-2xl bg-blush px-4 py-3 text-sm text-rose-deep">
          {errors.form}
        </p>
      ) : null}

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Guardando…" : "Agregar categoría"}
      </Button>
    </form>
  );
}

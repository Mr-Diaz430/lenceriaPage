"use client";

import { useActionState, useState } from "react";
import {
  archiveCategoryAction,
  moveCategoryAction,
  renameCategoryAction,
  unarchiveCategoryAction,
  type CategoryFormState,
} from "@/app/actions/admin-categories";
import type { AdminCategoryListItem } from "@/lib/admin-categories";
import { categorySlug } from "@/lib/categories";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";

const INITIAL_STATE: CategoryFormState = {};

/**
 * Una categoría en el panel (T4, S1, S2): se renombra, se mueve de lugar y se
 * archiva o se vuelve a mostrar. No hay nada que borre: archivar esconde de la
 * tienda y nada más, así que nunca se pierde la categoría ni sus productos.
 */
export function CategoryRow({
  item,
  isFirst,
  isLast,
}: {
  item: AdminCategoryListItem;
  isFirst: boolean;
  isLast: boolean;
}) {
  const [state, formAction, pending] = useActionState(renameCategoryAction, INITIAL_STATE);

  const [name, setName] = useState(item.name);
  const [slug, setSlug] = useState(item.slug);
  // Editing keeps the current link; touching the name does not overwrite it.
  const [slugTouched, setSlugTouched] = useState(true);

  const errors = state.errors ?? {};
  const archived = item.archivedAt !== null;
  const id = item.id;

  return (
    <div className="space-y-4 rounded-3xl border border-line bg-white/80 p-4 shadow-soft">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-display text-xl text-ink">{item.name}</p>
          <p className="mt-0.5 truncate text-sm text-ink-soft">/categoria/{item.slug}</p>
          <p className="mt-1 text-sm text-ink-soft">
            {item.productCount === 1 ? "1 producto" : `${item.productCount} productos`}
          </p>
        </div>
        {archived ? <Badge tone="rose">Archivada</Badge> : <Badge tone="gold">Visible</Badge>}
      </div>

      <form action={formAction} className="space-y-4">
        <input type="hidden" name="categoryId" value={id} />

        <Field id={`category-name-${id}`} label="Nombre" error={errors.name}>
          <Input
            id={`category-name-${id}`}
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
          id={`category-slug-${id}`}
          label="Enlace público"
          hint="Si lo cambiás, los enlaces viejos siguen funcionando y llevan al nuevo."
          error={errors.slug}
        >
          <Input
            id={`category-slug-${id}`}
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

        {state.ok ? (
          <p role="status" className="rounded-2xl bg-cream px-4 py-3 text-sm text-ink-soft">
            Guardamos los cambios.
          </p>
        ) : null}

        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? "Guardando…" : "Guardar cambios"}
        </Button>
      </form>

      <div className="flex gap-2">
        <form action={moveCategoryAction} className="flex-1">
          <input type="hidden" name="categoryId" value={id} />
          <input type="hidden" name="direction" value="up" />
          <Button
            type="submit"
            variant="secondary"
            size="lg"
            className="w-full"
            disabled={isFirst}
            aria-label={`Subir ${item.name}`}
          >
            Subir
          </Button>
        </form>

        <form action={moveCategoryAction} className="flex-1">
          <input type="hidden" name="categoryId" value={id} />
          <input type="hidden" name="direction" value="down" />
          <Button
            type="submit"
            variant="secondary"
            size="lg"
            className="w-full"
            disabled={isLast}
            aria-label={`Bajar ${item.name}`}
          >
            Bajar
          </Button>
        </form>
      </div>

      {archived ? (
        <form action={unarchiveCategoryAction}>
          <input type="hidden" name="categoryId" value={id} />
          <Button type="submit" variant="gold" size="lg" className="w-full">
            Volver a mostrar en la tienda
          </Button>
        </form>
      ) : (
        <form action={archiveCategoryAction} className="space-y-2">
          <input type="hidden" name="categoryId" value={id} />
          <Button type="submit" variant="secondary" size="lg" className="w-full">
            Archivar (sacar de la tienda)
          </Button>
          <p className="text-sm text-ink-soft/80">
            No se borra nada: la categoría queda guardada acá y sus productos no se tocan.
          </p>
        </form>
      )}
    </div>
  );
}

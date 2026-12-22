"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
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
import { Modal } from "@/components/ui/Modal";

const INITIAL_STATE: CategoryFormState = {};

/**
 * Una categoría en el panel (T2, S5, S6, S7): una sola fila de la tabla "Orden
 * de la tienda". Se renombra desde un modal, se mueve un paso con las flechas y
 * se archiva o se vuelve a mostrar. Nada borra: archivar esconde de la tienda y
 * la categoría sigue acá con sus productos intactos.
 *
 * En teléfonos la fila se acomoda como tarjeta con una grilla de dos columnas
 * para no desplazarse en horizontal; desde `sm` vuelve a ser una fila de tabla.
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
  const [editing, setEditing] = useState(false);

  const errors = state.errors ?? {};
  const archived = item.archivedAt !== null;
  const id = item.id;

  return (
    <tr className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 border-b border-line/70 px-4 py-4 last:border-0 sm:table-row sm:px-0 sm:py-0 sm:transition-colors sm:hover:bg-blush/30">
      <td className="col-start-2 row-start-2 flex items-center justify-end gap-2 sm:table-cell sm:col-auto sm:row-auto sm:px-4 sm:py-3 lg:px-6">
        <form action={moveCategoryAction}>
          <input type="hidden" name="categoryId" value={id} />
          <input type="hidden" name="direction" value="up" />
          <Button
            type="submit"
            variant="secondary"
            size="sm"
            disabled={isFirst}
            aria-label={`Subir ${item.name}`}
          >
            <span aria-hidden>↑</span>
          </Button>
        </form>

        <form action={moveCategoryAction}>
          <input type="hidden" name="categoryId" value={id} />
          <input type="hidden" name="direction" value="down" />
          <Button
            type="submit"
            variant="secondary"
            size="sm"
            disabled={isLast}
            aria-label={`Bajar ${item.name}`}
          >
            <span aria-hidden>↓</span>
          </Button>
        </form>
      </td>

      <td className="col-start-1 row-start-1 block min-w-0 sm:table-cell sm:col-auto sm:row-auto sm:px-4 sm:py-3 lg:px-6">
        <p className="truncate font-display text-lg text-ink">{item.name}</p>
        <Link
          href={`/categoria/${item.slug}`}
          className="mt-0.5 block truncate text-sm text-ink-soft hover:text-ink"
        >
          /categoria/{item.slug}
        </Link>
      </td>

      <td className="col-start-1 row-start-2 block text-sm text-ink-soft sm:table-cell sm:col-auto sm:row-auto sm:px-4 sm:py-3 lg:px-6 lg:whitespace-nowrap">
        {item.productCount === 1 ? "1 producto" : `${item.productCount} productos`}
      </td>

      <td className="col-start-2 row-start-1 block justify-self-end sm:table-cell sm:col-auto sm:row-auto sm:px-4 sm:py-3 lg:px-6 lg:whitespace-nowrap">
        {archived ? <Badge tone="rose">Archivada</Badge> : <Badge tone="gold">Visible</Badge>}
      </td>

      <td className="col-span-2 row-start-3 flex flex-wrap items-center gap-2 sm:table-cell sm:col-auto sm:row-auto sm:px-4 sm:py-3 sm:text-right lg:px-6 lg:whitespace-nowrap">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => setEditing(true)}
          aria-label={`Editar ${item.name}`}
        >
          Editar
        </Button>

        {archived ? (
          <form action={unarchiveCategoryAction}>
            <input type="hidden" name="categoryId" value={id} />
            <Button
              type="submit"
              variant="gold"
              size="sm"
              aria-label={`Mostrar ${item.name}`}
            >
              Mostrar
            </Button>
          </form>
        ) : (
          <form action={archiveCategoryAction}>
            <input type="hidden" name="categoryId" value={id} />
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              aria-label={`Archivar ${item.name}`}
            >
              Archivar
            </Button>
          </form>
        )}
      </td>

      <Modal open={editing} onClose={() => setEditing(false)} title={`Editar ${item.name}`}>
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
      </Modal>
    </tr>
  );
}

"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  createCategoryAction,
  type CategoryFormState,
} from "@/app/actions/admin-categories";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { categorySlug } from "@/lib/categories";

const INITIAL_STATE: CategoryFormState = {};

/**
 * Agregar una categoría (T2, S4): el alta sale del flujo de la página y vive en
 * un modal que se abre desde el botón del encabezado. Nombre y enlace público,
 * con palabras cotidianas: el enlace se completa solo con el nombre y se puede
 * cambiar si hace falta, y un enlace ya usado vuelve como error del campo, así
 * la dueña lo corrige y reintenta.
 *
 * El alta exitosa redirige (`createCategoryAction` nunca devuelve `ok`), y el
 * modal conserva su estado entre el refresco. Al enviar guardamos el objeto de
 * estado: si al terminar sigue siendo el mismo, la acción no devolvió error (se
 * creó y redirigió) y cerramos el modal limpiando los campos para no invitar a
 * un segundo envío duplicado. Si el objeto cambió, llegó un error de validación
 * y el modal queda abierto con sus mensajes y lo ya escrito.
 */
export function CategoryCreateForm() {
  const [state, formAction, pending] = useActionState(createCategoryAction, INITIAL_STATE);
  const [open, setOpen] = useState(false);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);

  // A submit snapshots the current action state. On a redirect (success) React
  // keeps that same object in place; a field or form error replaces it with a
  // new one, so identity tells "nothing came back" from "an error arrived".
  const submittedRef = useRef(false);
  const submittedStateRef = useRef<CategoryFormState | null>(null);

  const errors = state.errors ?? {};

  useEffect(() => {
    if (submittedRef.current && !pending && submittedStateRef.current === state) {
      setOpen(false);
      setName("");
      setSlug("");
      setSlugTouched(false);
    }
    if (submittedRef.current && !pending) {
      // Handled (success or error): stop tracking until the next submit.
      submittedRef.current = false;
      submittedStateRef.current = null;
    }
  }, [pending, state]);

  function closeModal() {
    setOpen(false);
    submittedRef.current = false;
    submittedStateRef.current = null;
  }

  return (
    <>
      <Button variant="primary" size="lg" onClick={() => setOpen(true)}>
        + Agregar categoría
      </Button>

      <Modal open={open} onClose={closeModal} title="Agregar una categoría">
        <form
          action={formAction}
          onSubmit={() => {
            submittedRef.current = true;
            submittedStateRef.current = state;
          }}
          className="space-y-4"
        >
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
      </Modal>
    </>
  );
}

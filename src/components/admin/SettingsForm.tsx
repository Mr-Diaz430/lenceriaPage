"use client";

import { useActionState, useState } from "react";
import { saveSettingsAction, type SettingsFormState } from "@/app/actions/admin-settings";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea } from "@/components/ui/Field";

const INITIAL_STATE: SettingsFormState = {};

/** The editable values the page hands the form, already merged with the defaults. */
export type SettingsFormValues = {
  siteName: string;
  whatsappNumber: string;
  aboutText: string;
  shippingText: string;
};

/**
 * Los datos de la tienda (S1, T8). Un solo formulario, campos grandes y ayudas
 * en palabras cotidianas. Todo queda como valor controlado, así un error de
 * validación no borra lo que la dueña ya escribió.
 */
export function SettingsForm({ settings }: { settings: SettingsFormValues }) {
  const [state, formAction, pending] = useActionState(saveSettingsAction, INITIAL_STATE);

  const [siteName, setSiteName] = useState(settings.siteName);
  const [whatsappNumber, setWhatsappNumber] = useState(settings.whatsappNumber);
  const [aboutText, setAboutText] = useState(settings.aboutText);
  const [shippingText, setShippingText] = useState(settings.shippingText);

  const errors = state.errors ?? {};

  return (
    <form action={formAction} className="space-y-6">
      <Field
        id="siteName"
        label="Nombre de la tienda"
        hint="Aparece en el encabezado y en el pie de todas las páginas."
        error={errors.siteName}
      >
        <Input
          id="siteName"
          name="siteName"
          value={siteName}
          onChange={(event) => setSiteName(event.target.value)}
          autoComplete="off"
          required
          className="h-14"
        />
      </Field>

      <Field
        id="whatsappNumber"
        label="Número de WhatsApp"
        hint="Es el número donde te escriben las clientas para cerrar el pedido."
        error={errors.whatsappNumber}
      >
        <Input
          id="whatsappNumber"
          name="whatsappNumber"
          value={whatsappNumber}
          onChange={(event) => setWhatsappNumber(event.target.value)}
          inputMode="tel"
          autoComplete="off"
          placeholder="+54 381 472 8682"
          required
          className="h-14"
        />
      </Field>

      <Field
        id="aboutText"
        label="Texto de “Quiénes somos”"
        hint="Si lo dejás vacío, vuelve al texto original de la tienda."
        error={errors.aboutText}
      >
        <Textarea
          id="aboutText"
          name="aboutText"
          value={aboutText}
          onChange={(event) => setAboutText(event.target.value)}
          className="min-h-44"
        />
      </Field>

      <Field
        id="shippingText"
        label="Texto de “Envíos y cambios”"
        hint="Si lo dejás vacío, vuelve al texto original de la tienda."
        error={errors.shippingText}
      >
        <Textarea
          id="shippingText"
          name="shippingText"
          value={shippingText}
          onChange={(event) => setShippingText(event.target.value)}
          className="min-h-36"
        />
      </Field>

      {errors.form ? (
        <p role="alert" className="rounded-2xl bg-blush px-4 py-3 text-sm text-rose-deep">
          {errors.form}
        </p>
      ) : null}

      {state.ok ? (
        <p role="status" className="rounded-2xl bg-cream px-4 py-3 text-sm text-ink-soft">
          Listo, guardamos los cambios. Ya se ven en la tienda.
        </p>
      ) : null}

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Guardando…" : "Guardar cambios"}
      </Button>
    </form>
  );
}

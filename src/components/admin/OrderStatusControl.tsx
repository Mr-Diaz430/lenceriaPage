"use client";

import { useActionState, useState, type FormEvent } from "react";
import { changeOrderStatusAction, type OrderStatusState } from "@/app/actions/admin-orders";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONES,
  isStatusCorrection,
  nextStatusActionLabel,
  normalNextOrderStatus,
  type OrderStatus,
} from "@/lib/admin-orders";

const INITIAL_STATE: OrderStatusState = {};

/**
 * Status control (S6, T6). The normal step is one big obvious button
 * (`Pendiente` -> `Pagado` -> `Entregado`); any other move is still allowed as a
 * correction from the panel below. Cancelling always asks for confirmation and
 * explains that it neither deletes the order nor returns stock. There is no
 * delete action anywhere (L3-f).
 */
export function OrderStatusControl({ code, status }: { code: string; status: OrderStatus }) {
  const [state, formAction, pending] = useActionState(changeOrderStatusAction, INITIAL_STATE);
  const [selected, setSelected] = useState<OrderStatus>(status);

  const next = normalNextOrderStatus(status);
  const cancelling = selected === "cancelled" && status !== "cancelled";
  const correcting = selected !== status && isStatusCorrection(status, selected);

  function confirmCancellation(event: FormEvent<HTMLFormElement>): void {
    if (
      selected === "cancelled" &&
      !window.confirm(
        "¿Cancelar este pedido? No se borra: queda guardado como cancelado. Además, el stock no vuelve solo; si querés, ajustalo a mano en Productos.",
      )
    ) {
      event.preventDefault();
    }
  }

  return (
    <section className="space-y-4 rounded-3xl border border-line bg-white/70 p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg">Estado del pedido</h2>
        <Badge tone={ORDER_STATUS_TONES[status]}>{ORDER_STATUS_LABELS[status]}</Badge>
      </div>

      {next ? (
        <form action={formAction}>
          <input type="hidden" name="code" value={code} />
          <input type="hidden" name="status" value={next} />
          <Button type="submit" variant="gold" size="lg" className="w-full" disabled={pending}>
            {pending ? "Guardando…" : nextStatusActionLabel(status)}
          </Button>
        </form>
      ) : (
        <p className="text-sm text-ink-soft">
          {status === "cancelled"
            ? "Este pedido está cancelado. Si fue un error, podés corregir el estado abajo."
            : "Este pedido ya está entregado. Si fue un error, podés corregir el estado abajo."}
        </p>
      )}

      <details className="rounded-2xl bg-cream/50 p-4">
        <summary className="cursor-pointer text-sm font-medium text-ink">Corregir el estado</summary>
        <p className="mt-2 text-sm text-ink-soft">
          Podés cambiarlo a cualquiera de los cuatro estados, incluso si te equivocaste antes.
        </p>

        <form action={formAction} onSubmit={confirmCancellation} className="mt-3 space-y-3">
          <input type="hidden" name="code" value={code} />
          <label htmlFor={`estado-${code}`} className="block text-sm font-medium text-ink">
            Nuevo estado
          </label>
          <select
            id={`estado-${code}`}
            name="status"
            value={selected}
            onChange={(event) => setSelected(event.target.value as OrderStatus)}
            className="h-14 w-full rounded-2xl border border-line bg-white/70 px-4 text-base text-ink focus:border-gold focus:outline-none"
          >
            {ORDER_STATUSES.map((option) => (
              <option key={option} value={option}>
                {ORDER_STATUS_LABELS[option]}
              </option>
            ))}
          </select>

          {cancelling ? (
            <p className="text-sm text-rose-deep">
              Cancelar no borra el pedido y no devuelve el stock: solo cambia el estado.
            </p>
          ) : correcting ? (
            <p className="text-sm text-ink-soft">Estás corrigiendo el estado de este pedido.</p>
          ) : null}

          <Button type="submit" variant="secondary" size="lg" className="w-full" disabled={pending}>
            {pending ? "Guardando…" : "Guardar estado"}
          </Button>
        </form>
      </details>

      {state.error ? (
        <p role="alert" className="text-sm text-rose-deep">
          {state.error}
        </p>
      ) : null}
      {state.ok ? (
        <p role="status" className="text-sm text-gold">
          Listo, guardamos el nuevo estado.
        </p>
      ) : null}
    </section>
  );
}

"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { OrderReceipt } from "@ccraices/shared/orders";
import { useOrderStatus } from "../../reservation-status";
import { cancelReservation } from "./cancel-reservation-action";

export function ReservationActions({ order }: { order: OrderReceipt }) {
  const status = useOrderStatus(order);
  const [confirming, setConfirming] = useState(false);
  const [state, action, pending] = useActionState(cancelReservation.bind(null, order.id), {});
  const trigger = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const [restoreFocus, setRestoreFocus] = useState(false);

  useEffect(() => {
    if (confirming) back.current?.focus();
    else if (restoreFocus) trigger.current?.focus();
  }, [confirming, restoreFocus]);

  if (status === "cancelled") {
    return <p className="reservation-cancel" role="status">Cancelaste la reserva. Las unidades volvieron a estar disponibles.</p>;
  }
  if (status !== "pending_payment" && status !== "payment_rejected") return null;

  return <div className="reservation-cancel">
    {confirming ? <form action={action}>
      <p>¿Quieres cancelar la reserva? Las unidades volverán al catálogo.</p>
      <div className="reservation-cancel-buttons">
        <button ref={back} type="button" className="btn account-secondary" disabled={pending}
          onClick={() => { setRestoreFocus(true); setConfirming(false); }}>Mantener reserva</button>
        <button className="btn cancel-reservation-button" disabled={pending}>
          {pending ? "Cancelando…" : "Confirmar cancelación"}
        </button>
      </div>
      {state.error && <p className="account-error" role="alert">{state.error}</p>}
    </form> : <button ref={trigger} type="button" className="text-link" onClick={() => setConfirming(true)}>
      Cancelar reserva
    </button>}
  </div>;
}

"use client";

import { useActionState } from "react";
import { CircleCheck } from "lucide-react";
import type { OrderReceipt } from "@ccraices/shared/orders";
import { simulatePayment } from "./payment-action";
import { useOrderStatus } from "./reservation-status";

export function SimulatedPayment({ order }: { order: OrderReceipt }) {
  const status = useOrderStatus(order);
  const [state, action, pending] = useActionState(simulatePayment.bind(null, order.id), {});

  if (status === "cancelled") return null;
  if (status === "payment_approved") return <p className="payment-approved" role="status">
    <CircleCheck aria-hidden /> Pago de prueba aprobado · Sin cobro
  </p>;

  return <section className="simulated-payment" aria-labelledby="simulated-payment-title">
    <h2 id="simulated-payment-title">Pago simulado</h2>
    <div aria-live="polite">
      {status === "expired" && <p>La reserva venció. Puedes volver al catálogo para iniciar otro pedido.</p>}
      {status === "payment_rejected" && <p>El pago de prueba se rechazó. Puedes reintentar mientras la reserva siga activa.</p>}
    </div>
    {(status === "pending_payment" || status === "payment_rejected") && <form action={action}>
      <p>Elige un escenario de prueba. No se cobrará dinero.</p>
      <fieldset disabled={pending}>
        <label htmlFor="demo-payment-outcome">Resultado a simular</label>
        <select id="demo-payment-outcome" name="outcome" defaultValue="approved">
          <option value="approved">Pago aprobado</option>
          <option value="rejected">Pago rechazado</option>
          <option value="expired">Reserva vencida</option>
        </select>
        <button className="btn primary">{pending ? "Simulando…" : "Simular pago"}</button>
      </fieldset>
      {state.error && <p role="alert" className="account-error">{state.error}</p>}
    </form>}
  </section>;
}

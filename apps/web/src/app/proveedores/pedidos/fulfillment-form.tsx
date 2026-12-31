"use client";

import type { FulfillmentStage } from "@ccraices/shared/orders";
import { ArrowRight } from "lucide-react";
import { useActionState, useState } from "react";
import { advanceFulfillment } from "./actions";
import styles from "../supplier.module.css";

const actionLabel: Record<FulfillmentStage, string> = {
  preparing: "Iniciar preparación",
  ready: "Marcar listo para despacho",
  shipped: "Registrar despacho",
  delivered: "Marcar como entregado",
};

export function FulfillmentForm({ id, requestId, stage }: {
  id: string; requestId: string; stage: FulfillmentStage;
}) {
  const [result, action, pending] = useActionState(advanceFulfillment.bind(null, id, requestId, stage), {});
  const [trackingNumber, setTrackingNumber] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  return <form action={action}>
    <fieldset disabled={pending} className={styles.form}>
      {stage === "shipped" && <>
        <label>Número de guía
          <input name="trackingNumber" minLength={3} maxLength={80} value={trackingNumber}
            onChange={event => setTrackingNumber(event.target.value)} required />
        </label>
        <label>Enlace oficial de seguimiento
          <input name="trackingUrl" type="url" maxLength={2048} value={trackingUrl}
            onChange={event => setTrackingUrl(event.target.value)} required />
        </label>
      </>}
      {result.error && <p role="alert" className={styles.error}>{result.error}</p>}
      <button className="btn primary">{pending ? "Guardando…" : actionLabel[stage]} <ArrowRight aria-hidden /></button>
    </fieldset>
  </form>;
}

"use client";

import { useActionState } from "react";
import { postShipmentUpdate } from "./actions";
import styles from "../supplier.module.css";

export function ShipmentUpdateForm({ id, requestId }: { id: string; requestId: string }) {
  const [result, action, pending] = useActionState(postShipmentUpdate.bind(null, id), { requestId });
  return <form action={action} aria-label="Registrar novedad del envío">
    <fieldset disabled={pending} className={styles.form}>
      <label>Novedad del envío
        <textarea key={result.requestId} name="note" rows={3} minLength={3} maxLength={500}
          defaultValue={result.note} required aria-describedby="shipment-update-visibility" />
      </label>
      <small id="shipment-update-visibility">El cliente verá este mensaje en Mis pedidos.</small>
      {result.error && <p role="alert" className={styles.error}>{result.error}</p>}
      <button className="btn primary">{pending ? "Guardando…" : "Registrar novedad"}</button>
      {result.saved && !pending && <p role="status">Novedad registrada.</p>}
    </fieldset>
  </form>;
}

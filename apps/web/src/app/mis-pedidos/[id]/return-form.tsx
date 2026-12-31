"use client";

import type { OrderDetail } from "@ccraices/shared/orders";
import { ChevronDown } from "lucide-react";
import { useActionState, useState } from "react";
import { PqrsAttachments } from "../../atencion-al-cliente/pqrs-attachments";
import { fileOrderReturn } from "./return-actions";
import styles from "./returns.module.css";

type RequestInfo = { orderId: string; requestKey: string; lines: OrderDetail["lines"] };

export function OrderReturnForm({ orderId, requestKey, lines }: RequestInfo) {
  const [attempt, setAttempt] = useState(requestKey);
  return <details className={styles.request}>
    <summary className="text-link">Solicitar devolución</summary>
    <Filing key={attempt} orderId={orderId} requestKey={attempt} lines={lines} restart={() => setAttempt(crypto.randomUUID())} />
  </details>;
}

function Filing({ orderId, requestKey, lines, restart }: RequestInfo & { restart: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [product, setProduct] = useState("");
  const [reason, setReason] = useState("");
  const [result, action, pending] = useActionState(fileOrderReturn.bind(null, orderId, requestKey), {});

  if (result.reference) return <>
    <p className={styles.confirmation} role="status">Devolución radicada con el número {result.reference}.</p>
    <button className="text-link" type="button" onClick={restart}>Solicitar otra devolución</button>
  </>;

  function submit(form: FormData) {
    files.forEach(file => form.append("attachments", file));
    action(form);
  }

  return <form action={submit} aria-label="Solicitar devolución">
    <fieldset className="pqrs-form" disabled={pending}>
      <label className="pqrs-select">Producto a devolver
        <select name="orderLineId" value={product} required onChange={event => setProduct(event.target.value)}>
          <option value="" disabled>Selecciona un producto</option>
          {lines.map(line => <option key={line.id} value={line.id}>
            {line.name} · {line.variant ?? "Estándar"} · {line.sku}
          </option>)}
        </select>
        <ChevronDown aria-hidden />
      </label>
      <label>Motivo de la devolución
        <textarea name="description" minLength={10} maxLength={2000} rows={3} required
          value={reason} onChange={event => setReason(event.target.value)} />
      </label>
      <PqrsAttachments files={files} onChange={setFiles} label="Adjuntar evidencia" />
      <label className="pqrs-consent">
        <input name="acceptedDemoConditions" type="checkbox" required />
        <span>Acepto que Raíces guarde estos datos para evaluar la demostración. Confirmo que usé datos de prueba y que no incluí información sensible.</span>
      </label>
      {result.error && <p role="alert" className="account-error">{result.error}</p>}
      <button className="btn primary">{pending ? "Radicando…" : "Radicar devolución"}</button>
    </fieldset>
  </form>;
}

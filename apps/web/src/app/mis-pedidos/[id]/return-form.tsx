"use client";

import { CircleCheck, Plus, RotateCcw, X } from "lucide-react";
import { useActionState, useState } from "react";
import { PqrsAttachments } from "../../atencion-al-cliente/pqrs-attachments";
import { fileOrderReturn } from "./return-actions";
import { OrderProduct, type ProductLine } from "./order-product";
import styles from "./returns.module.css";

type RequestInfo = { orderId: string; requestKey: string; lines: ProductLine[] };

export function OrderReturnForm({ orderId, requestKey, lines, hasRequests }: RequestInfo & { hasRequests: boolean }) {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [attempt, setAttempt] = useState(requestKey);
  const Icon = open ? X : hasRequests ? Plus : RotateCcw;
  return <>
    <button className={styles.toggle} aria-expanded={open} aria-controls="return-form" type="button"
      onClick={() => { setConfirmation(""); setOpen(!open); }}>
      <Icon aria-hidden />{open ? "Cerrar" : hasRequests ? "Nueva solicitud" : "Solicitar devolución"}
    </button>
    <div id="return-form" className={styles.request} hidden={!open}>
      <Filing key={attempt} orderId={orderId} requestKey={attempt} lines={lines} onSuccess={reference => {
        setConfirmation(reference);
        setOpen(false);
        setAttempt(crypto.randomUUID());
      }} />
    </div>
    {confirmation && <p className={styles.confirmation} role="status">
      <CircleCheck aria-hidden />Solicitud enviada · {confirmation}
    </p>}
  </>;
}

function Filing({ orderId, requestKey, lines, onSuccess }: RequestInfo & { onSuccess: (reference: string) => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [product, setProduct] = useState(lines.length === 1 ? lines[0].id : "");
  const [reason, setReason] = useState("");
  const [error, submit, pending] = useActionState(async (_: string, form: FormData) => {
    files.forEach(file => form.append("attachments", file));
    const result = await fileOrderReturn(orderId, requestKey, form);
    if (result.reference) onSuccess(result.reference);
    return result.error ?? "";
  }, "");

  return <form action={submit} aria-label="Solicitar devolución">
    <fieldset className="pqrs-form" disabled={pending}>
      <fieldset className={styles.choices}>
        <legend>Producto a devolver</legend>
        {lines.map(line => <label key={line.id}>
          <OrderProduct line={line}>
            {lines.length > 1 && <small>{line.sku}</small>}
          </OrderProduct>
          <input type="radio" name="orderLineId" value={line.id} checked={product === line.id}
            onChange={() => setProduct(line.id)} required />
        </label>)}
      </fieldset>
      <label>Motivo de la devolución
        <textarea name="description" minLength={10} maxLength={2000} rows={2} required placeholder="¿Qué pasó con el producto?"
          value={reason} onChange={event => setReason(event.target.value)} />
      </label>
      <PqrsAttachments files={files} onChange={setFiles} label="Adjuntar evidencia" />
      <label className="pqrs-consent">
        <input name="acceptedDemoConditions" type="checkbox" required />
        <span>Autorizo a Raíces a guardar estos datos para evaluar la demo. Usé solo datos de prueba sin información sensible.</span>
      </label>
      {error && <p role="alert" className="account-error">{error}</p>}
      <button className="btn primary">{pending ? "Radicando…" : "Radicar devolución"}</button>
    </fieldset>
  </form>;
}

"use client";

import { useActionState, useState } from "react";
import { Check, MessageSquareText, X } from "lucide-react";
import { reviewApplication, reviewDocument } from "./actions";
import type { ApplicationSearch } from "./filters";

type Props = { id: string; search: ApplicationSearch } | { id: string; documentId: string };

export function ReviewForm(props: Props) {
  const documentReview = "documentId" in props;
  const submit = documentReview ? reviewDocument.bind(null, props.id, props.documentId)
    : reviewApplication.bind(null, props.id, props.search);
  const [state, action, pending] = useActionState(submit, {});
  const [decision, setDecision] = useState("");
  const [reason, setReason] = useState("");
  const needsReason = !documentReview || decision === "correction";
  const options = documentReview
    ? [{ value: "accept", label: "Validar" }, { value: "correction", label: "Pedir corrección" }]
    : [{ value: "approve", label: "Aprobar" }, { value: "decline", label: "Rechazar" }];
  return <form action={action} className="review-form">
    <fieldset disabled={pending}>
      <legend className="sr-only">Decisión</legend>
      <div className="choices">
        {options.map(({ value, label }, index) => <label key={value}>
          <input type="radio" name="decision" value={value} checked={decision === value} onChange={() => setDecision(value)} required />
          {index === 0 ? <Check /> : <X />}{label}
        </label>)}
      </div>
      {decision === "approve" && <p className="muted">La aprobación preliminar habilita la carga de documentos.</p>}
      {needsReason && <label className="reason">{documentReview ? "Qué debe corregir el proveedor" : "Motivo de la decisión"}
        <textarea name="reason" rows={4} minLength={3} maxLength={500} required value={reason} onChange={event => setReason(event.target.value)} />
        <small><MessageSquareText />Visible para el postulante<span>{reason.length}/500</span></small>
      </label>}
      {state.error && <p role="alert">{state.error}</p>}
      <button className="button" disabled={!decision || (needsReason && reason.trim().length < 3)}>
        {pending ? "Guardando…" : documentReview ? "Guardar revisión" : "Guardar decisión"}
      </button>
    </fieldset>
  </form>;
}

"use client";

import { useActionState, useState } from "react";
import supplier from "../../proveedores/supplier.module.css";
import panel from "../catalogo/panel.module.css";
import { reviewApplication } from "./actions";

export function ApplicationReviewForm({ id, backQuery }: { id: string; backQuery: string }) {
  const [state, action, pending] = useActionState(reviewApplication.bind(null, id, backQuery), {});
  const [decision, setDecision] = useState("");
  const [reason, setReason] = useState("");
  return <form action={action} className={panel.actionForm}>
    <fieldset disabled={pending} className={supplier.form}>
      <label>Decisión
        <select name="decision" value={decision} onChange={event => setDecision(event.target.value)} required>
          <option value="" disabled>Elige una decisión</option>
          <option value="approve">Aprobar preliminarmente</option>
          <option value="decline">Rechazar</option>
        </select>
      </label>
      <label>Motivo
        <textarea name="reason" rows={4} minLength={3} maxLength={500} required value={reason}
          onChange={event => setReason(event.target.value)} aria-describedby="application-reason-hint" />
      </label>
      <p id="application-reason-hint">El motivo se mostrará a la persona postulante.</p>
      {state.error && <p role="alert" className={supplier.error}>{state.error}</p>}
      <button className="btn primary" disabled={pending || !decision || reason.trim().length < 3}>
        {pending ? "Guardando…" : "Guardar decisión"}
      </button>
    </fieldset>
  </form>;
}

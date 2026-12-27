"use client";

import { useActionState, useState } from "react";
import type { PqrsCaseDetail, PqrsStatus } from "@ccraices/shared/pqrs";
import workflow from "@ccraices/shared/pqrs-workflow.json";
import { loginStaff, recordActivity } from "./actions";
import styles from "./inbox.module.css";

export function StaffLogin() {
  const [result, action, pending] = useActionState(loginStaff, {});
  return <section className={styles.login}>
    <h1>Acceso del personal</h1>
    <form action={action} className={styles.form}>
      <label>Correo <input name="email" type="email" autoComplete="username" maxLength={254} required /></label>
      <label>Contraseña <input name="password" type="password" autoComplete="current-password" maxLength={128} required /></label>
      {result.error && <p role="alert" className={styles.error}>{result.error}</p>}
      <button className="btn primary" disabled={pending}>{pending ? "Ingresando…" : "Iniciar sesión"}</button>
    </form>
  </section>;
}

type ActivityDraft = Pick<PqrsCaseDetail, "id" | "revision" | "priority" | "status" | "assignee" | "staff">;

export function ActivityForm({ detail, requestId }: { detail: ActivityDraft; requestId: string }) {
  const [result, action, pending] = useActionState(recordActivity.bind(null, detail.id), {});
  const [status, setStatus] = useState<PqrsStatus>(detail.status);
  const [priority, setPriority] = useState(detail.priority);
  const [assignee, setAssignee] = useState(detail.assignee?.id ?? "");
  const [note, setNote] = useState("");
  const statusOptions = [detail.status, ...workflow.transitions[detail.status]] as PqrsStatus[];
  const formerAssignee = detail.assignee && !detail.staff.some(staff => staff.id === detail.assignee?.id) ? detail.assignee : null;

  let noteLabel = "Actuación o motivo del cambio";
  if (status !== detail.status) {
    if (status === "responded") noteLabel = "Respuesta registrada";
    if (status === "resolved") noteLabel = "Solución ejecutada";
    if (status === "closed") noteLabel = "Verificación y motivo de cierre";
    if (status === "in_review" && detail.status !== "filed") noteLabel = "Motivo de reapertura";
  }

  return <form action={action}>
    <input type="hidden" name="requestId" value={requestId} />
    <input type="hidden" name="revision" value={detail.revision} />
    <fieldset className={styles.form} disabled={pending}>
      <div className={styles.field}>
        <label htmlFor="activity-status">Estado</label>
        <select id="activity-status" name="status" value={status} onChange={event => setStatus(event.target.value as PqrsStatus)}>
          {statusOptions.map(value => <option value={value} key={value}>{workflow.status[value]}</option>)}
        </select>
      </div>
      <div className={styles.field}>
        <label htmlFor="activity-assignee">Responsable</label>
        <select id="activity-assignee" name="assigneeId" value={assignee} onChange={event => setAssignee(event.target.value)}>
          <option value="">Sin asignar</option>
          {formerAssignee && <option value={formerAssignee.id}>{formerAssignee.name} (inactivo)</option>}
          {detail.staff.map(staff => <option value={staff.id} key={staff.id}>{staff.name}</option>)}
        </select>
      </div>
      <div className={styles.field}>
        <label htmlFor="activity-priority">Prioridad</label>
        <select id="activity-priority" name="priority" value={priority} onChange={event => setPriority(event.target.value as typeof priority)}>
          {Object.entries(workflow.priority).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
      </div>
      <label>{noteLabel}
        <textarea rows={5} name="note" value={note} onChange={event => setNote(event.target.value)} minLength={3} maxLength={2000} required />
      </label>
      {result.error && <p role="alert" className={styles.error}>{result.error}</p>}
      <button className="btn primary">{pending ? "Guardando…" : "Guardar actuación"}</button>
    </fieldset>
  </form>;
}

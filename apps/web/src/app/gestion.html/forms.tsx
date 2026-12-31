"use client";

import { useActionState, useState } from "react";
import type { PqrsCaseDetail, PqrsReturnStep, PqrsStatus } from "@ccraices/shared/pqrs";
import limits from "@ccraices/shared/pqrs-attachments.json";
import workflow from "@ccraices/shared/pqrs-workflow.json";
import { decideReopening, decideReturn, loginStaff, recordActivity, saveReturnProgress } from "./actions";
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

type ActivityDraft = Pick<PqrsCaseDetail, "id" | "revision" | "priority" | "status" | "assignee" | "staff" | "pendingReopening" | "permissions">;

export function ActivityForm({ detail, requestId }: { detail: ActivityDraft; requestId: string }) {
  const [result, action, pending] = useActionState(recordActivity.bind(null, detail.id), {});
  const [status, setStatus] = useState<PqrsStatus>(detail.status);
  const [priority, setPriority] = useState(detail.priority);
  const [assignee, setAssignee] = useState(detail.assignee?.id ?? "");
  const [note, setNote] = useState("");
  const [response, setResponse] = useState("");
  const transitions = detail.pendingReopening ? [] : workflow.transitions[detail.status];
  const advance = detail.permissions.includes("pqrs.advance");
  const assign = detail.permissions.includes("pqrs.assign");
  const respond = detail.permissions.includes("pqrs.respond");
  const statusOptions = [detail.status, ...transitions.filter(option => option === "responded" ? respond : advance)] as PqrsStatus[];
  const formerAssignee = detail.assignee && !detail.staff.some(staff => staff.id === detail.assignee?.id) ? detail.assignee : null;
  const canRespond = status === "responded" && respond;
  const requiresResponse = canRespond && status !== detail.status;
  const publishing = requiresResponse || (canRespond && response.trim().length > 0);

  let noteHelp;
  if (status !== detail.status) {
    if (status === "resolved") noteHelp = "Describe la solución ejecutada.";
    if (status === "closed") noteHelp = "Registra la verificación y el motivo de cierre.";
    if (status === "in_review" && detail.status !== "filed") noteHelp = "Indica el motivo de reapertura.";
  }

  return <form action={action}>
    <input type="hidden" name="requestId" value={requestId} />
    <input type="hidden" name="revision" value={detail.revision} />
    <fieldset className={styles.form} disabled={pending}>
      {statusOptions.length > 1 ? <div className={styles.field}>
        <label htmlFor="activity-status">Estado</label>
        <select id="activity-status" name="status" value={status} onChange={event => setStatus(event.target.value as PqrsStatus)}>
          {statusOptions.map(value => <option value={value} key={value}>{workflow.status[value]}</option>)}
        </select>
      </div> : <input type="hidden" name="status" value={detail.status} />}
      {assign ? <div className={styles.field}>
        <label htmlFor="activity-assignee">Responsable</label>
        <select id="activity-assignee" name="assigneeId" value={assignee} onChange={event => setAssignee(event.target.value)}>
          <option value="">Sin asignar</option>
          {formerAssignee && <option value={formerAssignee.id}>{formerAssignee.name} (inactivo)</option>}
          {detail.staff.map(staff => <option value={staff.id} key={staff.id}>{staff.name}</option>)}
        </select>
      </div> : <input type="hidden" name="assigneeId" value={detail.assignee?.id ?? ""} />}
      {advance ? <div className={styles.field}>
        <label htmlFor="activity-priority">Prioridad</label>
        <select id="activity-priority" name="priority" value={priority} onChange={event => setPriority(event.target.value as typeof priority)}>
          {Object.entries(workflow.priority).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
      </div> : <input type="hidden" name="priority" value={detail.priority} />}
      {canRespond && <div className={styles.responseField}>
        <label htmlFor="activity-response">Respuesta al cliente</label>
        <p id="activity-response-help">La persona que tenga el radicado y el código privado podrá leerla.</p>
        <textarea id="activity-response" rows={6} name="response" value={response}
          onChange={event => setResponse(event.target.value)} minLength={3} maxLength={4000}
          aria-describedby="activity-response-help" required={requiresResponse} />
      </div>}
      <label>Nota interna{publishing ? " (opcional)" : ""}
        {noteHelp && <span className={styles.formHelp}>{noteHelp}</span>}
        <textarea rows={4} name="note" value={note} onChange={event => setNote(event.target.value)}
          minLength={3} maxLength={2000} required={!publishing} />
      </label>
      {result.error && <p role="alert" className={styles.error}>{result.error}</p>}
      <button className="btn primary">{pending ? (publishing ? "Publicando…" : "Guardando…")
        : (publishing ? "Publicar respuesta" : "Guardar actuación")}</button>
    </fieldset>
  </form>;
}

export function ReopeningDecisionForm({ caseId, requestId, revision }: { caseId: string; requestId: string; revision: number }) {
  const [result, action, pending] = useActionState(decideReopening.bind(null, caseId, requestId), {});
  const [outcome, setOutcome] = useState("");
  const [response, setResponse] = useState("");
  return <form action={action} className={styles.reopeningForm}>
    <input type="hidden" name="revision" value={revision} />
    <fieldset className={styles.form} disabled={pending}>
      <label>Decisión de reapertura
        <select name="outcome" value={outcome} onChange={event => setOutcome(event.target.value)} required>
          <option value="">Selecciona una decisión</option>
          <option value="reopened">Reabrir y pasar a revisión</option>
          <option value="declined">Mantener el estado del caso</option>
        </select>
      </label>
      <label>Respuesta al cliente
        <textarea name="response" rows={4} value={response} onChange={event => setResponse(event.target.value)}
          minLength={3} maxLength={4000} required />
      </label>
      {result.error && <p role="alert" className={styles.error}>{result.error}</p>}
      <button className="btn primary">{pending ? "Publicando…" : "Publicar decisión"}</button>
    </fieldset>
  </form>;
}

export function ReturnDecisionForm({ caseId, requestId, revision }: { caseId: string; requestId: string; revision: number }) {
  const [result, action, pending] = useActionState(decideReturn.bind(null, caseId, requestId, revision), {});
  const [outcome, setOutcome] = useState("");
  const [reason, setReason] = useState("");
  return <form action={action} aria-label="Decidir devolución" className={styles.reopeningForm}>
    <fieldset className={styles.form} disabled={pending}>
      <label>Decisión
        <select name="outcome" value={outcome} onChange={event => setOutcome(event.target.value)} required>
          <option value="" disabled>Selecciona una decisión</option>
          <option value="approved">Aprobar devolución</option>
          <option value="rejected">Rechazar devolución</option>
        </select>
      </label>
      <label>Motivo de la decisión
        <textarea name="reason" value={reason} onChange={event => setReason(event.target.value)} rows={4}
          minLength={3} maxLength={4000} required aria-describedby="return-reason-help" />
      </label>
      <p id="return-reason-help" className={styles.formHelp}>El cliente verá el motivo en Mis pedidos.</p>
      {result.error && <p role="alert" className={styles.error}>{result.error}</p>}
      <button className="btn primary">{pending ? "Publicando…" : "Publicar decisión de devolución"}</button>
    </fieldset>
  </form>;
}

export function ReturnProgressForm({ caseId, requestId, step }: { caseId: string; requestId: string; step: PqrsReturnStep }) {
  const [result, action, pending] = useActionState(saveReturnProgress.bind(null, caseId, requestId, step), {});
  const label = step === "received" ? "Registrar recepción" : "Confirmar reembolso";
  return <form action={action} aria-label={label} className={styles.reopeningForm}>
    <fieldset className={styles.form} disabled={pending}>
      {step === "refunded" && <>
        <label>Comprobante del reembolso
          <input name="receipt" type="file" accept={limits.extensions.join(",")} required aria-describedby="refund-receipt-help" />
        </label>
        <p id="refund-receipt-help" className={styles.formHelp}>Adjunta el comprobante del reembolso realizado. PDF o imagen, hasta 2 MB.</p>
      </>}
      {result.error && <p role="alert" className={styles.error}>{result.error}</p>}
      <button className="btn primary">{pending ? "Guardando…" : label}</button>
    </fieldset>
  </form>;
}

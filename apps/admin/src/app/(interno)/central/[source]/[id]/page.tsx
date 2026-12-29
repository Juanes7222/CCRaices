import type { CaseEvent, InternalCaseDetail } from "@ccraices/shared/internal-inbox";
import workflow from "@ccraices/shared/pqrs-workflow.json";
import { previewQuery } from "@ccraices/shared/private-files";
import Link from "next/link";
import { notFound } from "next/navigation";
import { panelRequest } from "../../../../api";
import { centralPath, deadlineInput, deadlineLabels, deadlineTime, detailUrl, sourceLabels, statuses, statusLabel } from "../../filters";
import { CaseForm } from "./form";
import { DocumentPreview } from "../../../postulaciones/[id]/document-preview";
import s from "./management.module.css";

export const metadata = { title: "Gestión del expediente" };

function timestamp(value: string) {
  return deadlineTime.format(new Date(value));
}

function history(event: CaseEvent) {
  switch (event.action) {
    case "assign": return { title: "Responsable", previous: event.previous?.name ?? "Sin asignar", next: event.next?.name ?? "Sin asignar" };
    case "escalate": return { title: "Escalamiento", previous: event.previous ? "Escalado" : "Sin escalar", next: event.next ? "Escalado" : "Sin escalar" };
    case "deadline": return { title: "Vencimiento", previous: event.previous ? timestamp(event.previous) : "Sin fecha",
      next: event.next ? timestamp(event.next) : "Sin fecha" };
    case "authorize": return { title: "Autorización administrativa", previous: statuses.internal.pending_authorization,
      next: statuses.internal[event.next] };
    case "pqrs_activity": {
      const label = ({ status, priority, assignee }: typeof event.previous) =>
        [workflow.status[status], workflow.priority[priority], assignee ?? "Sin asignar"].join(" · ");
      return { title: "Actuación PQRS", previous: label(event.previous), next: label(event.next) };
    }
  }
}

export default async function CaseManagement({ params }: { params: Promise<{ source: string; id: string }> }) {
  const { source, id } = await params;
  const result = await panelRequest<InternalCaseDetail>(`/cases/${encodeURIComponent(source)}/${encodeURIComponent(id)}`);
  if ("error" in result) {
    if (result.status === 404) notFound();
    return <><Link href={centralPath} className="return">Volver a la central</Link><p role="alert">{result.error}</p></>;
  }
  const { entry, revision, pqrsRevision, responsibleId, actions, candidates, events, filing } = result.data;
  const form = { source, id, revision, pqrsRevision };
  return <>
    <Link href={centralPath} className="return">Volver a la central</Link>
    <header className={s.heading}>
      <p>{sourceLabels[entry.source]} · {entry.reference}{entry.ticket && ` / ${entry.ticket}`}</p>
      <h1>{entry.subject}</h1>
      {entry.source !== "internal" && <Link href={detailUrl(entry)} className="return" prefetch={false}>Abrir expediente original</Link>}
    </header>
    <dl className={s.summary}>
      <div><dt>Estado</dt><dd>{statusLabel(entry)}</dd></div>
      <div><dt>Responsable</dt><dd>{entry.responsible ?? "Sin asignar"}</dd></div>
      <div><dt>Escalamiento</dt><dd>{entry.escalated ? "Escalado" : "Sin escalar"}</dd></div>
      <div><dt>Vencimiento</dt><dd>{entry.dueAt ? <time dateTime={entry.dueAt}>{timestamp(entry.dueAt)}</time> : "Sin fecha"}
        {entry.alert && <strong className={s.alert} data-alert={entry.alert}>{deadlineLabels[entry.alert]}</strong>}
      </dd></div>
    </dl>
    {filing && <section className={s.history} aria-label="Radicación">
      <h2>Radicación</h2>
      <dl className="facts">
        <div><dt>Tipo de solicitud</dt><dd>{filing.type.code} · {filing.type.name}</dd></div>
        <div><dt>Categoría</dt><dd>{filing.type.category.code} · {filing.type.category.name}</dd></div>
        <div><dt>Solicitante</dt><dd>{filing.requester}</dd></div>
        <div><dt>Radicó</dt><dd>{filing.filer}</dd></div>
        <div><dt>Descripción</dt><dd>{filing.description}</dd></div>
      </dl>
      {entry.status === "pending_authorization" && <p>Este trámite requiere autorización administrativa antes de su ejecución.</p>}
      {entry.status === "approved" && filing.type.category.requiresAdminApproval && <p>Ejecución del trámite pendiente.</p>}
      {filing.evidence.length > 0 && <section aria-label="Evidencias">
        <h3>Evidencias</h3>
        <ul>{filing.evidence.map(file => {
          const href = `/evidencias/${entry.id}/${file.id}`;
          return <li className="document-links" key={file.id}>
            <DocumentPreview name={file.name} metadata={`${Math.ceil(file.byteSize / 1024)} KB`} href={href + previewQuery} />
            <a className="document-download" href={href} download>Descargar {file.name}</a>
          </li>;
        })}</ul>
      </section>}
    </section>}
    {actions.length > 0 && <section aria-label="Actuaciones" className={s.forms} key={`${revision}-${pqrsRevision}`}>
      {actions.includes("authorize") && <CaseForm {...form} action="authorize" label="Autorización administrativa">
        <label>Decisión
          <select name="outcome" defaultValue="" required>
            <option value="" disabled>Selecciona una decisión</option>
            <option value="approved">Aprobar</option>
            <option value="rejected">Rechazar</option>
          </select>
        </label>
      </CaseForm>}
      {actions.includes("assign") && <CaseForm {...form} action="assign" label="Asignar responsable">
        <label>Responsable
          <select name="responsibleId" defaultValue={responsibleId ?? ""}>
            <option value="">Sin asignar</option>
            {responsibleId && !candidates.some(member => member.id === responsibleId) &&
              <option value={responsibleId} disabled>{entry.responsible} (no disponible)</option>}
            {candidates.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
          </select>
        </label>
      </CaseForm>}
      {actions.includes("escalate") && <CaseForm {...form} action="escalate" label="Gestionar escalamiento">
        <label>Escalamiento
          <select name="escalated" defaultValue={entry.escalated ? "yes" : "no"}>
            <option value="no">Sin escalar</option><option value="yes">Escalado</option>
          </select>
        </label>
      </CaseForm>}
      {actions.includes("deadline") && <CaseForm {...form} action="deadline" label="Gestionar vencimiento">
        <label>Fecha y hora de vencimiento
          <input name="dueAt" type="datetime-local" defaultValue={entry.dueAt ? deadlineInput(entry.dueAt) : ""} />
        </label>
        <small>Hora de Bogotá. Deja el campo vacío para retirar la fecha.</small>
      </CaseForm>}
    </section>}
    <section className={s.history} aria-labelledby="case-history">
      <h2 id="case-history">Historial de actuaciones</h2>
      {events.length || filing ? <ol>{events.map(event => {
        const item = history(event);
        return <li key={event.id}>
          <strong>{item.title}</strong>
          <small>{event.actor}{event.action === "authorize" && ` (${event.actorRole.toUpperCase()})`} · <time dateTime={event.createdAt}>{timestamp(event.createdAt)}</time></small>
          <p>{item.previous === item.next ? item.next : <><span>{item.previous}</span> → <span>{item.next}</span></>}</p>
          {event.reason && <p className={s.reason}>{event.reason}</p>}
        </li>;
      })}{filing && <li>
        <strong>Radicación interna</strong>
        <small>{filing.filer} · <time dateTime={filing.createdAt}>{timestamp(filing.createdAt)}</time></small>
        <p>{entry.reference} · {entry.ticket}</p>
        {filing.evidence.length > 0 && <p>Evidencias: {filing.evidence.map(file => file.name).join(", ")}</p>}
      </li>}</ol> : <p>Todavía no hay actuaciones registradas.</p>}
    </section>
  </>;
}

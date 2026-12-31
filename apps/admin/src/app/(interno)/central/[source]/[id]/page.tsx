import { randomUUID } from "node:crypto";
import type { CaseEvent, CaseEvidence, InternalCaseDetail, InternalRequestWorkAction } from "@ccraices/shared/internal-inbox";
import limits from "@ccraices/shared/pqrs-attachments.json";
import workflow from "@ccraices/shared/pqrs-workflow.json";
import { previewQuery } from "@ccraices/shared/private-files";
import { ArrowLeft, ArrowRight, ArrowUpRight, CalendarCheck, CalendarClock, CheckCheck, ChevronsUp, ClipboardCheck, FileText, MessageSquare, ShieldCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { panelRequest } from "../../../../api";
import { centralPath, deadlineInput, deadlineLabels, deadlineTime, originalDetailUrl, sourceLabels, statuses, statusLabel } from "../../filters";
import { CaseForm, Reference, ReturnDecisionForm, ReturnProgressForm, Tracking } from "./form";
import { DocumentPreview } from "../../../postulaciones/[id]/document-preview";
import s from "./management.module.css";

export const metadata = { title: "Gestión del expediente" };

function timestamp(value: string) {
  return deadlineTime.format(new Date(value));
}

const workLabels = {
  schedule: { title: "Programación", status: "scheduled" },
  execute: { title: "Ejecución", status: "executed" },
  verify: { title: "Verificación", status: "verified" },
} as const satisfies Record<InternalRequestWorkAction, { title: string; status: keyof typeof statuses.internal }>;
const historyRoles = { a1: "A1", a2: "A2", employee: "Empleado" };

function EvidenceList({ basePath, files }: { basePath: string; files: CaseEvidence[] }) {
  return <ul>{files.map(file => {
    const href = `${basePath}/${file.id}`;
    return <li className="document-links" key={file.id}>
      <DocumentPreview name={file.name} metadata={`${Math.ceil(file.byteSize / 1024)} KB`} href={href + previewQuery} />
      <a className="document-download" href={href} download>Descargar {file.name}</a>
    </li>;
  })}</ul>;
}

const eventIcons = {
  assign: UserRound, escalate: ChevronsUp, deadline: CalendarClock, authorize: ShieldCheck,
  schedule: CalendarCheck, execute: ClipboardCheck, verify: CheckCheck, pqrs_activity: MessageSquare,
};

function history(event: CaseEvent) {
  switch (event.action) {
    case "assign": return { title: "Responsable", previous: event.previous?.name ?? "Sin asignar", next: event.next?.name ?? "Sin asignar" };
    case "escalate": return { title: "Escalamiento", previous: event.previous ? "Escalado" : "Sin escalar", next: event.next ? "Escalado" : "Sin escalar" };
    case "deadline": return { title: "Vencimiento", previous: event.previous ? timestamp(event.previous) : "Sin fecha",
      next: event.next ? timestamp(event.next) : "Sin fecha" };
    case "authorize": return { title: "Autorización administrativa", previous: statuses.internal.pending_authorization,
      next: statuses.internal[event.next] };
    case "schedule":
    case "execute":
    case "verify":
      return { title: event.action === "schedule" && event.previous === "scheduled" ? "Reprogramación" : workLabels[event.action].title,
        previous: statuses.internal[event.previous], next: statuses.internal[workLabels[event.action].status] };
    case "pqrs_activity": {
      const label = ({ status, priority, assignee }: typeof event.previous) =>
        [workflow.status[status], workflow.priority[priority], assignee ?? "Sin asignar"].join(" · ");
      const title = event.returnOutcome ? `Devolución ${workflow.returnOutcome[event.returnOutcome].toLowerCase()}` : "Actuación PQRS";
      return { title, previous: label(event.previous), next: label(event.next) };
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
  const { entry, revision, pqrsRevision, responsibleId, actions, candidates, events, filing, canAttachWorkEvidence, returnReview, returnSubmission } = result.data;
  const form = { source, id, revision, pqrsRevision };
  const schedule = events.find(event => event.action === "schedule");
  const scheduledTime = schedule && "scheduledAt" in schedule ? schedule.scheduledAt : null;
  const evidenceInput = canAttachWorkEvidence ? <label>Evidencias (opcional)
    <input name="evidence" type="file" multiple accept={limits.extensions.join(",")} />
    <small>Hasta dos PDF, JPG o PNG de 2 MB cada uno.</small>
  </label> : null;
  const hasWork = actions.some(action => ["authorize", "schedule", "execute", "verify"].includes(action));
  return <article className={s.case}>
    <nav aria-label="Expediente" className={s.links}>
      <Link href={centralPath}><ArrowLeft aria-hidden />Volver a la central</Link>
      {entry.returnStage ? <Link href={centralPath + "?tipo=devolucion"} className={s.original}>
        Ver devoluciones
      </Link> : entry.source !== "internal" && <Link href={originalDetailUrl(entry)} prefetch={false} className={s.original}>
        {entry.source === "catalog" ? "Abrir revisión de catálogo" : entry.source === "pqrs" ? "Abrir central de PQRS" : "Abrir postulación"}
        <ArrowUpRight aria-hidden />
      </Link>}
    </nav>
    <div className={s.sheet}>
      <header className={s.heading}>
        <div>
          <div className={s.title}>
            <h1>{entry.subject}</h1>
            <span className={`status ${s.status}`} data-state={entry.status}>
              <span className="sr-only">Estado </span>{statusLabel(entry)}
            </span>
          </div>
          <p className={s.subtitle}>{sourceLabels[entry.source]}{entry.source === "catalog" && ` · ${entry.kind}`}
            {entry.source !== "pqrs" && entry.context && ` · ${entry.context}`}
            {entry.priority && ` · Prioridad ${workflow.priority[entry.priority].toLowerCase()}`}
            {entry.pendingReopening && " · Reapertura pendiente"}
          </p>
        </div>
        <div className={s.record}>
          <p>Referencia del expediente</p>
          <Reference value={entry.ticket ? `${entry.reference} / ${entry.ticket}` : entry.reference} />
          <p>Radicación · <time dateTime={entry.createdAt}>{timestamp(entry.createdAt)}</time></p>
        </div>
      </header>
      <div className={s.layout}>
        {returnSubmission && <section className={s.filing} aria-labelledby="return-submission">
          <h2 id="return-submission">Datos de la devolución</h2>
          <dl className="facts">
            {returnSubmission.orderId && <div><dt>Pedido</dt><dd title={returnSubmission.orderId}>#{returnSubmission.orderId.slice(0, 8).toUpperCase()}</dd></div>}
            {returnSubmission.store && <div><dt>Tienda</dt><dd>{returnSubmission.store}</dd></div>}
            {returnSubmission.product && <div><dt>Producto</dt><dd>{returnSubmission.product}</dd></div>}
            <div><dt>Solicitante</dt><dd>{returnSubmission.name}</dd></div>
          </dl>
          <section aria-label="Motivo de la solicitud">
            <h3>Motivo de la solicitud</h3>
            <p className={s.reason}>{returnSubmission.description}</p>
          </section>
          <section aria-label="Evidencia del cliente">
            <h3>Evidencia del cliente</h3>
            {returnSubmission.attachments.length > 0
              ? <EvidenceList basePath={`/devoluciones/${id}/evidencia`} files={returnSubmission.attachments} />
              : <p>El cliente no adjuntó archivos.</p>}
          </section>
        </section>}
        {filing && <section className={s.filing} aria-label="Radicación">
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
            <EvidenceList basePath={`/evidencias/${entry.id}`} files={filing.evidence} />
          </section>}
        </section>}
        <aside className={s.side} aria-label="Gestión del expediente">
          {returnReview && <section className={s.returnReview} aria-labelledby="case-return">
            <h2 id="case-return">Decisión de devolución</h2>
            {returnReview.decision ? <>
              <p><strong>{workflow.returnOutcome[returnReview.decision.outcome]}</strong></p>
              <p>{returnReview.decision.actor} · <time dateTime={returnReview.decision.decidedAt}>{timestamp(returnReview.decision.decidedAt)}</time></p>
              <p className={s.reason}>{returnReview.decision.reason}</p>
            </> : returnReview.canDecide && pqrsRevision !== null
              ? <ReturnDecisionForm id={id} revision={pqrsRevision} requestId={randomUUID()} key={pqrsRevision} />
              : <p>La decisión no está disponible para este expediente con tu acceso actual.</p>}
          </section>}
          {returnReview?.decision?.outcome === "approved" && <section className={s.returnReview} aria-labelledby="return-progress">
            <h2 id="return-progress">Avance de la devolución</h2>
            {returnReview.progress.receivedAt ? <p>Producto recibido · <time dateTime={returnReview.progress.receivedAt}>
              {timestamp(returnReview.progress.receivedAt)}
            </time></p> : <p>Pendiente de recepción</p>}
            {returnReview.progress.refund ? <>
              <p>Reembolso confirmado · <time dateTime={returnReview.progress.refund.confirmedAt}>
                {timestamp(returnReview.progress.refund.confirmedAt)}
              </time></p>
              <a className="return" href={`/devoluciones/${id}/comprobante`}>Descargar comprobante de reembolso</a>
            </> : <p>Reembolso pendiente</p>}
            {returnReview.nextStep && <ReturnProgressForm id={id} requestId={randomUUID()} step={returnReview.nextStep} key={returnReview.nextStep} />}
          </section>}
          <Tracking {...form} key={id} rows={[
            { action: "assign", value: entry.responsible ?? "Sin asignar",
              editor: actions.includes("assign") && <label>Responsable
                <select name="responsibleId" defaultValue={responsibleId ?? ""}>
                  <option value="">Sin asignar</option>
                  {responsibleId && !candidates.some(member => member.id === responsibleId) &&
                    <option value={responsibleId} disabled>{entry.responsible} (no disponible)</option>}
                  {candidates.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
                </select>
              </label> },
            { action: "escalate", value: entry.escalated ? <strong className={s.alert}>Escalado</strong> : "Sin escalar",
              editor: actions.includes("escalate") && <label>Escalamiento
                <select name="escalated" defaultValue={entry.escalated ? "yes" : "no"}>
                  <option value="no">Sin escalar</option><option value="yes">Escalado</option>
                </select>
              </label> },
            { action: "deadline", value: <>
              {entry.dueAt ? <time dateTime={entry.dueAt}>{timestamp(entry.dueAt)}</time> : "Sin fecha"}
              {entry.alert && <strong className={s.alert} data-alert={entry.alert}>{deadlineLabels[entry.alert]}</strong>}
            </>, editor: actions.includes("deadline") && <label>Fecha y hora de vencimiento
              <input name="dueAt" type="datetime-local" defaultValue={entry.dueAt ? deadlineInput(entry.dueAt) : ""} />
              <small>Hora de Bogotá. Deja el campo vacío para retirar la fecha.</small>
            </label> },
          ]} />
          {scheduledTime && <p className={s.scheduled}>Fecha programada
            <time dateTime={scheduledTime}>{timestamp(scheduledTime)}</time>
          </p>}
          {hasWork && <section aria-label="Actuaciones" className={s.work} key={`${revision}-${pqrsRevision}`}>
            {actions.includes("authorize") && <CaseForm {...form} action="authorize" label="Autorización administrativa">
              <label>Decisión
                <select name="outcome" defaultValue="" required>
                  <option value="" disabled>Selecciona una decisión</option>
                  <option value="approved">Aprobar</option>
                  <option value="rejected">Rechazar</option>
                </select>
              </label>
            </CaseForm>}
            {actions.includes("schedule") && <CaseForm {...form} action="schedule" label={scheduledTime ? "Reprogramar ejecución" : "Programar ejecución"}>
              <label>Fecha y hora programadas
                <input name="scheduledAt" type="datetime-local" defaultValue={scheduledTime ? deadlineInput(scheduledTime) : ""} required />
                <small>Hora de Bogotá.</small>
              </label>
              {evidenceInput}
            </CaseForm>}
            {actions.includes("execute") && <CaseForm {...form} action="execute" label="Registrar ejecución">
              <p>Describe la actuación realizada y su resultado.</p>
              {evidenceInput}
            </CaseForm>}
            {actions.includes("verify") && <CaseForm {...form} action="verify" label="Verificar ejecución">
              <p>Registra qué comprobaste sobre la ejecución.</p>
              {evidenceInput}
            </CaseForm>}
          </section>}
        </aside>
        <section className={s.history} aria-labelledby="case-history">
          <h2 id="case-history">Historial de actuaciones</h2>
          <ol>
            {events.map(event => {
              const item = history(event);
              const Icon = eventIcons[event.action];
              return <li key={event.id}>
                <span className={s.marker}><Icon aria-hidden /></span>
                <header>
                  <h3>{item.title}</h3>
                  <time dateTime={event.createdAt}>{timestamp(event.createdAt)}</time>
                </header>
                <p className={s.actor}>{event.actor}{"actorRole" in event && ` (${historyRoles[event.actorRole]})`}</p>
                <p className={s.change}>
                  {item.previous !== item.next && <><span>{item.previous}</span><ArrowRight aria-hidden /><span className="sr-only">cambió a</span></>}
                  <strong>{item.next}</strong>
                </p>
                {event.reason && <p className={s.reason}>{event.reason}</p>}
                {"scheduledAt" in event && event.scheduledAt && <p>Programada para <time dateTime={event.scheduledAt}>{timestamp(event.scheduledAt)}</time></p>}
                {"evidence" in event && event.evidence.length > 0 && <EvidenceList basePath={`/evidencias/${entry.id}`} files={event.evidence} />}
              </li>;
            })}
            <li>
              <span className={s.marker}><FileText aria-hidden /></span>
              <header>
                <h3>{filing ? "Radicación interna" : "Radicación"}</h3>
                <time dateTime={entry.createdAt}>{timestamp(entry.createdAt)}</time>
              </header>
              {filing ? <>
                <p className={s.actor}>{filing.filer}</p>
                <p>{entry.reference} · {entry.ticket}</p>
                {filing.evidence.length > 0 && <p>Evidencias: {filing.evidence.map(file => file.name).join(", ")}</p>}
              </> : <p className={s.actor}>{sourceLabels[entry.source]}</p>}
            </li>
          </ol>
        </section>
      </div>
    </div>
  </article>;
}

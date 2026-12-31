import { randomUUID } from "node:crypto";
import type { PqrsCaseDetail } from "@ccraices/shared/pqrs";
import { previewQuery } from "@ccraices/shared/private-files";
import kinds from "@ccraices/shared/pqrs-types.json";
import workflow from "@ccraices/shared/pqrs-workflow.json";
import { Download } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { money } from "../../../data/market";
import { ReservationStatus } from "../../reservation-status";
import { PrivateFilePreview } from "../../media/private-file-preview";
import { ActivityForm, ReopeningDecisionForm, ReturnDecisionForm, ReturnProgressForm } from "../forms";
import { inboxPath, staffRequest } from "../staff-api";
import styles from "../inbox.module.css";

const date = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });
const paymentLabel = { approved: "Pago aprobado", rejected: "Pago rechazado", expired: "Reserva vencida" };

export default async function PqrsDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await staffRequest<PqrsCaseDetail>("/support/inbox/" + encodeURIComponent(id));
  if ("error" in result) {
    if (result.status === 401) redirect(inboxPath);
    if (result.status === 404) notFound();
    return <p className={styles.error} role="alert">{result.error}</p>;
  }
  const detail = result.data;
  const { revision, status, priority, assignee, staff, pendingReopening, permissions, returnReview } = detail;
  return <>
    <Link href={inboxPath} className="text-link">Volver a la bandeja</Link>
    <div className={styles.caseHeading}>
      <p>{detail.reference} / {detail.ticket}</p>
      <h1>{detail.subject}</h1>
      <p>{kinds[detail.kind as keyof typeof kinds] ?? detail.kind} <span className={styles.priority}
        data-priority={detail.priority}>{workflow.priority[detail.priority]}</span></p>
    </div>
    <div className={styles.columns}>
      <div className={styles.sections}>
        <section className={styles.panel} aria-labelledby="case-summary">
          <h2 id="case-summary">Solicitud</h2>
          <dl className={styles.facts}>
            <div><dt>Estado</dt><dd>{workflow.status[detail.status]}</dd></div>
            <div><dt>Responsable</dt><dd>{detail.assignee?.name ?? "Sin asignar"}</dd></div>
            <div><dt>Solicitante</dt><dd>{detail.name}</dd></div>
            <div><dt>Correo</dt><dd>{detail.email}</dd></div>
            <div><dt>Radicación</dt><dd><time dateTime={detail.createdAt}>{date.format(new Date(detail.createdAt))}</time></dd></div>
          </dl>
          <p className={styles.note}>{detail.description}</p>
          {detail.requestedResolution && <><h3>Solución esperada</h3><p className={styles.note}>{detail.requestedResolution}</p></>}
        </section>
        {!!detail.reopenRequests?.length && <section className={styles.panel} aria-labelledby="case-reopening">
          <h2 id="case-reopening">Solicitudes de reapertura</h2>
          <ol className={styles.history}>{detail.reopenRequests.map(request => <li key={request.id}>
            <div>
              <strong>{request.decision ? (request.decision.outcome === "reopened" ? "Caso reabierto" : "Se mantuvo el estado")
                : "Pendiente de decisión"}</strong>
              <time dateTime={request.requestedAt}>{date.format(new Date(request.requestedAt))}</time>
            </div>
            <p className={styles.note}>{request.reason}</p>
            {request.decision ? <div className={styles.publishedResponse}>
              <strong>Respuesta de {request.decidedBy}</strong>{" "}
              <time dateTime={request.decision.decidedAt}>{date.format(new Date(request.decision.decidedAt))}</time>
              <p className={styles.note}>{request.decision.response}</p>
            </div> : permissions.includes("pqrs.reopen") && <ReopeningDecisionForm caseId={id} requestId={request.id} revision={revision} />}
          </li>)}</ol>
        </section>}
        {detail.order && <section className={styles.panel} aria-labelledby="case-order">
          <h2 id="case-order">Pedido asociado</h2>
          <dl className={styles.facts}>
            <div><dt>Tienda</dt><dd>{detail.order.store}</dd></div>
            <div><dt>Pedido</dt><dd>{detail.order.id}</dd></div>
            <div><dt>Fecha</dt><dd><time dateTime={detail.order.createdAt}>{date.format(new Date(detail.order.createdAt))}</time></dd></div>
            <div><dt>Estado</dt><dd><ReservationStatus status={detail.order.status} stockHoldUntil={detail.order.stockHoldUntil} /></dd></div>
            <div><dt>Total</dt><dd>{money(detail.order.totalCop)} COP</dd></div>
            {detail.order.product && <div><dt>Producto reportado</dt><dd>{detail.order.product}</dd></div>}
            {detail.order.payment && <div><dt>Intento asociado</dt><dd>{paymentLabel[detail.order.payment]}</dd></div>}
          </dl>
          <ul className={styles.products}>{detail.order.items.map((item, index) => <li key={item.sku + "-" + index}>
            <span>{item.name}{item.variant ? ", " + item.variant : ""}<small>{item.sku}</small></span>
            <span>× {item.count}</span>
          </li>)}</ul>
        </section>}
        {detail.attachments.length > 0 && <section className={styles.panel} aria-labelledby="case-files">
          <h2 id="case-files">Adjuntos</h2>
          <ul className={styles.attachments}>{detail.attachments.map(file => {
            const href = inboxPath + "/" + id + "/adjuntos/" + file.id;
            return <li key={file.id}>
              <PrivateFilePreview href={href + previewQuery} name={file.name} />
              <small>{Math.max(1, Math.round(file.byteSize / 1024))} KB</small>
              <a className={styles.attachmentDownload} href={href} download aria-label={"Descargar " + file.name}>
                <Download size={16} aria-hidden />Descargar
              </a>
            </li>;
          })}</ul>
        </section>}
        <section className={styles.panel} aria-labelledby="case-history">
          <h2 id="case-history">Historial de actuaciones</h2>
          {detail.activities.length ? <ol className={styles.history}>{detail.activities.map(event => <li key={event.id}>
            <div><strong>{event.actorName}</strong><time dateTime={event.createdAt}>{date.format(new Date(event.createdAt))}</time></div>
            {event.previousStatus !== event.status && <p>Estado de {workflow.status[event.previousStatus]} a {workflow.status[event.status]}</p>}
            {event.previousPriority !== event.priority && <p>Prioridad de {workflow.priority[event.previousPriority]} a {workflow.priority[event.priority]}</p>}
            {event.previousAssignee !== event.assignee && <p>{event.assignee ? "Asignación a " + event.assignee : "Asignación retirada"}</p>}
            {event.response && <div className={styles.publishedResponse}>
              <strong>Respuesta publicada</strong>
              <p className={styles.note}>{event.response}</p>
            </div>}
            {event.note && <p className={styles.note}><strong>Nota interna</strong>{"\n"}{event.note}</p>}
          </li>)}</ol> : <p className={styles.empty}>Aún no hay actuaciones registradas.</p>}
        </section>
      </div>
      <div className={styles.sections}>
        {returnReview && (returnReview.decision || returnReview.canDecide) && <section className={styles.panel} aria-labelledby="case-return">
          <h2 id="case-return">Decisión de devolución</h2>
          {returnReview.decision ? <div className={styles.publishedResponse}>
            <strong>{workflow.returnOutcome[returnReview.decision.outcome]}</strong>
            <p>{returnReview.decision.actor} · <time dateTime={returnReview.decision.decidedAt}>
              {date.format(new Date(returnReview.decision.decidedAt))}
            </time></p>
            <p className={styles.note}>{returnReview.decision.reason}</p>
          </div> : <ReturnDecisionForm caseId={id} revision={revision} requestId={randomUUID()} key={revision} />}
        </section>}
        {returnReview?.decision?.outcome === "approved" && <section className={styles.panel} aria-labelledby="return-progress">
          <h2 id="return-progress">Avance de la devolución</h2>
          <div className={styles.publishedResponse}>
            {returnReview.progress.receivedAt ? <p>Producto recibido · <time dateTime={returnReview.progress.receivedAt}>
              {date.format(new Date(returnReview.progress.receivedAt))}
            </time></p> : <p>Pendiente de recepción</p>}
            {returnReview.progress.refund ? <>
              <p>Reembolso confirmado · <time dateTime={returnReview.progress.refund.confirmedAt}>
                {date.format(new Date(returnReview.progress.refund.confirmedAt))}
              </time></p>
              <a className="text-link" href={`${inboxPath}/${id}/adjuntos/reembolso`}>Descargar comprobante de reembolso</a>
            </> : <p>Reembolso pendiente</p>}
          </div>
          {returnReview.nextStep && <ReturnProgressForm caseId={id} requestId={randomUUID()} step={returnReview.nextStep} key={returnReview.nextStep} />}
        </section>}
        <section className={styles.panel} aria-labelledby="case-activity">
          <h2 id="case-activity">Registrar actuación</h2>
          {permissions.some(permission => ["pqrs.advance", "pqrs.assign", "pqrs.respond", "pqrs.comment"].includes(permission)) &&
            <ActivityForm detail={{ id, revision, status, priority, assignee, staff, pendingReopening, permissions }} requestId={randomUUID()} key={revision} />}
        </section>
      </div>
    </div>
  </>;
}

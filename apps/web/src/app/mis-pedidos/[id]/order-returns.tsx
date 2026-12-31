import { randomUUID } from "node:crypto";
import type { OrderDetail, OrderReturnRequest } from "@ccraices/shared/orders";
import workflow from "@ccraices/shared/pqrs-workflow.json";
import { BadgeCheck, ChevronDown, CircleCheck, CircleX, Clock3, Download, PackageCheck, ReceiptText } from "lucide-react";
import { Milestones } from "./milestones";
import { OrderProduct, type ProductLine } from "./order-product";
import { OrderReturnForm } from "./return-form";
import styles from "./returns.module.css";

const date = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota",
});

function returnStatus({ decision, progress, status }: OrderReturnRequest) {
  if (decision?.outcome === "rejected") return { label: workflow.returnOutcome.rejected, Icon: CircleX };
  if (progress.refund) return { label: "Reembolso confirmado", Icon: CircleCheck };
  if (progress.receivedAt) return { label: "Reembolso pendiente", Icon: Clock3 };
  if (decision?.outcome === "approved") return { label: "Pendiente de recepción", Icon: Clock3 };
  return { label: workflow.status[status], Icon: status === "filed" || status === "in_review" ? Clock3 : CircleCheck };
}

function ReturnDetails({ request, product }: { request: OrderReturnRequest; product?: ProductLine }) {
  const { decision, progress, response } = request;
  return <details className={styles.details}>
    <summary>
      {decision ? "Ver decisión" : response ? "Ver respuesta" : "Ver detalles"} <ChevronDown aria-hidden />
    </summary>
    <div className={styles.content}>
      {decision && <div>
        <strong>Motivo de la decisión</strong>
        <p>{decision.reason}</p>
      </div>}
      {response && <div><strong>Respuesta de Atención</strong><p>{response}</p></div>}
      <dl>
        {product && <><dt>SKU</dt><dd>{product.sku}</dd></>}
        <dt>Solicitud</dt><dd><time dateTime={request.createdAt}>{date.format(new Date(request.createdAt))}</time></dd>
        {decision && <><dt>Decisión</dt><dd><time dateTime={decision.decidedAt}>{date.format(new Date(decision.decidedAt))}</time></dd></>}
        {progress.receivedAt && <><dt>Producto recibido</dt>
          <dd><time dateTime={progress.receivedAt}>{date.format(new Date(progress.receivedAt))}</time></dd></>}
        {progress.refund && <><dt>Reembolso</dt>
          <dd><time dateTime={progress.refund.confirmedAt}>{date.format(new Date(progress.refund.confirmedAt))}</time></dd></>}
      </dl>
    </div>
  </details>;
}

function returnSummary(request: OrderReturnRequest) {
  const { decision, progress, status, createdAt } = request;
  if (progress.refund) return { label: "Fecha del reembolso", at: progress.refund.confirmedAt };
  if (progress.receivedAt) return { label: "Producto recibido", at: progress.receivedAt, next: "Falta confirmar el reembolso." };
  if (decision?.outcome === "approved") return {
    label: "Devolución aprobada", at: decision.decidedAt, next: "Atención aún debe confirmar la recepción del producto.",
  };
  if (decision) return { label: "Devolución rechazada", at: decision.decidedAt };
  return {
    label: "Solicitud recibida", at: createdAt,
    next: status === "filed" ? "Atención aún debe revisar la solicitud." : undefined,
  };
}

function ReturnItem({ orderId, request, product }: { orderId: string; request: OrderReturnRequest; product?: ProductLine }) {
  const { label, Icon } = returnStatus(request);
  const { receivedAt, refund } = request.progress;
  const latest = returnSummary(request);
  return <li className={styles.item}>
    <div className={styles.info}>
      <OrderProduct line={product}><small>{request.reference}</small></OrderProduct>
      <span className={styles.status}><Icon aria-hidden />{label}</span>
    </div>
    <div className={styles.latest}>
      <div><strong>{latest.label}</strong><time dateTime={latest.at}>{date.format(new Date(latest.at))}</time></div>
      {latest.next && <p>{latest.next}</p>}
    </div>
    {request.decision?.outcome === "approved" && <Milestones label="Avance de la devolución"
      current={refund ? 2 : receivedAt ? 1 : 0} steps={[
        { label: "Aprobada", Icon: BadgeCheck },
        { label: receivedAt ? "Recibido" : "Recepción", Icon: PackageCheck },
        { label: "Reembolso", Icon: ReceiptText },
      ]} />}
    <div className={styles.actions}>
      <ReturnDetails request={request} product={product} />
      {refund && <a aria-label="Descargar comprobante de reembolso"
        href={`/mis-pedidos/${orderId}/devoluciones/${request.id}/comprobante`}>
        <Download aria-hidden />Descargar comprobante
      </a>}
    </div>
  </li>;
}

export function OrderReturns({ order, lines }: { order: OrderDetail; lines: ProductLine[] }) {
  const canFile = order.fulfillmentStatus === "delivered" && lines.length > 0;
  const requests = order.returnRequests;
  if (!canFile && !requests.length) return null;
  const products = new Map(lines.map(line => [line.id, line]));
  return <section className={styles.section} id="order-returns" aria-labelledby="returns-title">
    <h2 id="returns-title">Devoluciones</h2>
    {canFile && <OrderReturnForm orderId={order.id} lines={lines} requestKey={randomUUID()} hasRequests={requests.length > 0} />}
    {requests.length > 0 && <ul className={styles.requests} aria-label="Solicitudes de devolución">
      {requests.map(request => <ReturnItem key={request.id} orderId={order.id} request={request}
        product={request.orderLineId ? products.get(request.orderLineId) : undefined} />)}
    </ul>}
  </section>;
}

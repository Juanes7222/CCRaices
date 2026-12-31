import { randomUUID } from "node:crypto";
import type { OrderDetail } from "@ccraices/shared/orders";
import workflow from "@ccraices/shared/pqrs-workflow.json";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { accountRequest } from "../../account-api";
import Image from "next/image";
import { productThumbnail } from "../../media/product-thumbnail";
import { Storefront, loadCatalog } from "../../storefront";
import { StoreLink } from "../../store-link";
import { ReservationStatus } from "../../reservation-status";
import { SimulatedPayment } from "../../simulated-payment";
import { FulfillmentBadge, OrderTracking } from "../../order-tracking";
import { money } from "../../../data/market";
import { ReservationActions } from "./reservation-actions";
import { OrderReturnForm } from "./return-form";
import styles from "./returns.module.css";

export const metadata = { title: "Detalle del pedido | Raíces" };

const date = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota",
});

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await accountRequest<OrderDetail>("/orders/" + encodeURIComponent(id));
  if ("error" in result) {
    if (result.status === 401) redirect("/mi-cuenta?siguiente=pedidos");
    if (result.status === 404) notFound();
  }

  return <Storefront destination={{ kind: "order", id }}>
    <section className="commerce orders-page">
      <div className="order-history">
        <StoreLink href="/mis-pedidos" className="text-link" back><ChevronLeft />Mis pedidos</StoreLink>
        {"error" in result ? <>
          <h1>Detalle del pedido</h1>
          <p role="alert" className="account-error">{result.error}</p>
        </> : <OrderContent order={result.data} />}
      </div>
    </section>
  </Storefront>;
}

async function OrderContent({ order }: { order: OrderDetail }) {
  const { products } = await loadCatalog();
  const photos = new Map(products.filter(item => item.storeId === order.storeId).map(item => [item.sku, item.image]));
  const place = order.municipality === order.department ? order.department : order.municipality + ", " + order.department;
  return <>
    <header className="order-detail-title">
      <h1>{order.storeName}</h1>
      {order.fulfillmentStatus ? <FulfillmentBadge status={order.fulfillmentStatus} />
        : <ReservationStatus status={order.status} stockHoldUntil={order.stockHoldUntil} />}
    </header>
    <small className="order-reference">Pedido {order.id}</small>
    <div className="order-detail-grid">
      <section>
        <h2>Productos</h2>
        <ul className="order-products">
          {order.lines.map((line, index) => {
            const photo = photos.get(line.sku);
            return <li key={line.sku + ":" + index}>
              {photo && <Image src={productThumbnail(photo)} width={64} height={64} alt="" unoptimized />}
              <div><strong>{line.name}</strong><small>{line.variant ?? "Estándar"}</small></div>
              <span>{line.count} × {money(line.price)}</span>
            </li>;
          })}
        </ul>
        <h2>Entrega</h2>
        <address>
          {order.addressLine}<br />
          {order.addressDetails && <>{order.addressDetails}<br /></>}
          {place}
        </address>
        <small>{order.carrier}</small>
        {order.status === "payment_approved" && <section className="order-tracking" aria-labelledby="order-tracking-title">
          <h2 id="order-tracking-title">Seguimiento</h2>
          <OrderTracking events={order.fulfillmentEvents ?? []} />
        </section>}
        <StoreLink className="text-link" href={"/atencion-al-cliente?pedido=" + order.id + "#radicar"}>Pedir ayuda con este pedido</StoreLink>
        <OrderReturns order={order} />
      </section>
      <section className="order-receipt" aria-label="Resumen del pedido">
        <dl>
          <dt>Productos</dt><dd>{money(order.subtotalCop)} COP</dd>
          <dt>Envío</dt><dd>{money(order.freightCop)} COP</dd>
          {order.carrierReference && <><dt>Referencia de la cotización</dt><dd>{order.carrierReference}</dd></>}
          <dt>Total confirmado</dt><dd>{money(order.totalCop)} COP</dd>
        </dl>
        {(order.status === "pending_payment" || order.status === "payment_rejected") && <>
          <small>Vencimiento de la reserva</small>
          <time dateTime={order.stockHoldUntil}>{date.format(new Date(order.stockHoldUntil))} (hora de Colombia)</time>
        </>}
        <small>Pedido de prueba</small>
        <SimulatedPayment order={order} />
        <ReservationActions order={order} />
        {order.status === "payment_approved" && <StoreLink className="text-link"
          href={"/atencion-al-cliente?pedido=" + order.id + "&motivo=cancelacion#radicar"}>Solicitar cancelación</StoreLink>}
      </section>
    </div>
  </>;
}

function OrderReturns({ order }: { order: OrderDetail }) {
  const canFile = order.fulfillmentStatus === "delivered" && order.lines.length > 0;
  if (!canFile && !order.returnRequests.length) return null;
  const products = new Map(order.lines.map(line => [line.id, line]));
  return <section className={styles.section} aria-labelledby="order-returns">
    <h2 id="order-returns">Devoluciones</h2>
    {order.returnRequests.length > 0 && <ul className={styles.requests} aria-label="Solicitudes de devolución">
      {order.returnRequests.map(request => {
        const product = request.orderLineId ? products.get(request.orderLineId) : undefined;
        return <li key={request.reference}>
          <div className={styles.requestTitle}>
            <strong>{request.reference}</strong><span className={styles.status}>
              {request.decision ? workflow.returnOutcome[request.decision.outcome] : workflow.status[request.status]}
            </span>
          </div>
          <p className={styles.detail}>{product ? `${product.name} · ${product.variant ?? "Estándar"} · ${product.sku}` : "Pedido"}</p>
          <time dateTime={request.createdAt}>{date.format(new Date(request.createdAt))}</time>
          {request.decision && <div className={styles.response}>
            <strong>Motivo de la decisión</strong>
            <p>{request.decision.reason}</p>
            <time dateTime={request.decision.decidedAt}>{date.format(new Date(request.decision.decidedAt))}</time>
          </div>}
          {request.decision?.outcome === "approved" && <div className={styles.progress}>
            <p>{request.progress.receivedAt ? <>
              <strong>Producto recibido</strong> · <time dateTime={request.progress.receivedAt}>
                {date.format(new Date(request.progress.receivedAt))}
              </time>
            </> : "Pendiente de recepción"}</p>
            <p>{request.progress.refund ? <>
              <strong>Reembolso confirmado</strong> · <time dateTime={request.progress.refund.confirmedAt}>
                {date.format(new Date(request.progress.refund.confirmedAt))}
              </time>
            </> : "Reembolso pendiente"}</p>
            {request.progress.refund && <a className="text-link"
              href={`/mis-pedidos/${order.id}/devoluciones/${request.id}/comprobante`}>Descargar comprobante de reembolso</a>}
          </div>}
          {request.response && <p className={styles.response}>{request.response}</p>}
        </li>;
      })}
    </ul>}
    {canFile && <OrderReturnForm orderId={order.id} lines={order.lines} requestKey={randomUUID()} />}
  </section>;
}

import type { OrderDetail } from "@ccraices/shared/orders";
import { notFound, redirect } from "next/navigation";
import { ChevronDown, ChevronLeft, CircleHelp } from "lucide-react";
import { accountRequest } from "../../account-api";
import { Storefront, loadCatalog } from "../../storefront";
import { StoreLink } from "../../store-link";
import { ReservationStatus } from "../../reservation-status";
import { SimulatedPayment } from "../../simulated-payment";
import { money } from "../../../data/market";
import { ReservationActions } from "./reservation-actions";
import { OrderReturns } from "./order-returns";
import { OrderProduct } from "./order-product";
import { Delivery } from "./delivery";
import detail from "./detail.module.css";

export const metadata = { title: "Detalle del pedido | Raíces" };

const date = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota",
});
const orderDate = new Intl.DateTimeFormat("es-CO", { dateStyle: "long", timeZone: "America/Bogota" });

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await accountRequest<OrderDetail>("/orders/" + encodeURIComponent(id));
  if ("error" in result) {
    if (result.status === 401) redirect("/mi-cuenta?siguiente=pedidos");
    if (result.status === 404) notFound();
  }

  return <Storefront destination={{ kind: "order", id }}>
    <section className={`commerce orders-page ${detail.page}`}>
      <div className="order-history">
        <div className={detail.navigation}>
          <StoreLink href="/mis-pedidos" back><ChevronLeft aria-hidden />Mis pedidos</StoreLink>
          {"data" in result && <StoreLink href={`/atencion-al-cliente?pedido=${result.data.id}#radicar`}>
            <CircleHelp aria-hidden />Ayuda con el pedido
          </StoreLink>}
        </div>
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
  const lines = order.lines.map(line => ({ ...line, photo: photos.get(line.sku) }));
  const approved = order.status === "payment_approved";
  return <>
    <header className={detail.heading}>
      <h1>{order.storeName}</h1>
      <div className={detail.meta}>
        <details>
          <summary>Pedido #{order.id.slice(0, 8).toUpperCase()} <ChevronDown aria-hidden /></summary>
          <span>{order.id}</span>
        </details>
        <time dateTime={order.createdAt}>{orderDate.format(new Date(order.createdAt))}</time>
      </div>
      {!approved && <ReservationStatus status={order.status} stockHoldUntil={order.stockHoldUntil} />}
    </header>
    <div className={detail.layout}>
      <div>
        <Delivery order={order} />
        <OrderReturns order={order} lines={lines} />
      </div>
      <section className={`order-receipt ${detail.receipt}`} aria-label="Resumen del pedido">
        <h2>Tu compra</h2>
        <ul className={detail.products} aria-label="Productos">
          {lines.map(line => <li key={line.id}>
            <OrderProduct line={line}><small>{line.count} × {money(line.price)}</small></OrderProduct>
          </li>)}
        </ul>
        <dl>
          <dt>Subtotal</dt><dd>{money(order.subtotalCop)}</dd>
          <dt>Envío</dt><dd>{money(order.freightCop)}</dd>
          <dt>Total</dt><dd>{money(order.totalCop)} COP</dd>
        </dl>
        {(order.status === "pending_payment" || order.status === "payment_rejected") && <>
          <small>Vencimiento de la reserva</small>
          <time dateTime={order.stockHoldUntil}>{date.format(new Date(order.stockHoldUntil))} (hora de Colombia)</time>
        </>}
        <SimulatedPayment order={order} />
        <ReservationActions order={order} />
        {approved && <StoreLink className="text-link"
          href={"/atencion-al-cliente?pedido=" + order.id + "&motivo=cancelacion#radicar"}>Solicitar cancelación</StoreLink>}
      </section>
    </div>
  </>;
}

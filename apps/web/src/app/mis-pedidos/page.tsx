import type { OrderSummary } from "@ccraices/shared/orders";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { accountRequest } from "../account-api";
import { Storefront } from "../storefront";
import { StoreLink } from "../store-link";
import { ReservationStatus } from "../reservation-status";
import { FulfillmentBadge } from "../order-tracking";
import { money } from "../../data/market";

export const metadata = { title: "Mis pedidos | Raíces" };

const date = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "America/Bogota" });

export default async function OrdersPage() {
  const result = await accountRequest<OrderSummary[]>("/orders");
  if ("error" in result && result.status === 401) redirect("/mi-cuenta?siguiente=pedidos");

  return <Storefront destination={{ kind: "orders" }}>
    <section className="commerce orders-page">
      <div className="order-history">
        <h1>Mis pedidos</h1>
        {"error" in result ? <p className="account-error" role="alert">{result.error}</p> : result.data.length === 0 ? <>
          <p className="account-intro">Aún no tienes pedidos de prueba en esta cuenta.</p>
          <StoreLink className="btn primary" href="/catalogo">Explorar catálogo <ArrowRight /></StoreLink>
        </> : <ul className="history-list">
          {result.data.map(order => <li key={order.id}>
            <StoreLink href={"/mis-pedidos/" + order.id} prefetch={false}>
              <div>
                <h2>{order.storeName}</h2>
                <small>Pedido {order.id.slice(0, 8).toUpperCase()}</small>
                <small>{date.format(new Date(order.createdAt))}</small>
                {order.latestShipmentUpdate && <small className="history-shipment-update">{order.latestShipmentUpdate}</small>}
              </div>
              <div className="history-amount">
                {order.fulfillmentStatus ? <FulfillmentBadge status={order.fulfillmentStatus} />
                  : <ReservationStatus status={order.status} stockHoldUntil={order.stockHoldUntil} />}
                <strong>{money(order.totalCop)} COP</strong>
              </div>
              <ArrowRight />
            </StoreLink>
          </li>)}
        </ul>}
        <StoreLink className="text-link" href="/atencion-al-cliente">Atención al cliente</StoreLink>
      </div>
    </section>
  </Storefront>;
}

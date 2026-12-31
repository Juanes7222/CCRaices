"use client";

import type { OrderListItem } from "@ccraices/shared/orders";
import { ChevronRight, CircleCheck, CircleX, Clock3, CreditCard, MessageSquareText, Package, PackageCheck, TimerOff, Truck } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { money } from "../../data/market";
import { productThumbnail } from "../media/product-thumbnail";
import { fulfillmentLabels } from "../order-tracking";
import { reservationLabels, useOrderStatus } from "../reservation-status";
import { StoreLink } from "../store-link";
import styles from "./orders.module.css";

type Order = OrderListItem & { photo?: string | null };
const date = new Intl.DateTimeFormat("es", {
  day: "numeric", month: "short", year: "numeric", timeZone: "America/Bogota",
});
const filters = ["Todos", "En curso", "Finalizados"] as const;
type Filter = typeof filters[number];
const icons = {
  pending_payment: CreditCard, payment_rejected: CircleX, expired: TimerOff, cancelled: CircleX,
  awaiting_preparation: Clock3, preparing: Package, ready: PackageCheck, shipped: Truck, delivered: CircleCheck,
};
const labels = { ...reservationLabels, ...fulfillmentLabels };

function OrderRow({ order, filter }: { order: Order; filter: Filter }) {
  const payment = useOrderStatus(order);
  const status = payment === "payment_approved" ? order.fulfillmentStatus ?? "awaiting_preparation" : payment;
  const finished = status === "delivered" || status === "cancelled" || status === "expired";
  if (filter !== "Todos" && filter !== (finished ? "Finalizados" : "En curso")) return null;

  const Icon = icons[status];
  const first = order.firstProduct;
  return <li>
    <StoreLink className={styles.card} href={`/mis-pedidos/${order.id}`} prefetch={false}>
      <span className={styles.photo}>
        {order.photo ? <Image src={productThumbnail(order.photo)} alt="" width={88} height={88} unoptimized />
          : <Package aria-hidden />}
      </span>
      <div className={styles.purchase}>
        <h2>{order.storeName}</h2>
        {first && <p>
          <span>{first.count > 1 && `${first.count} × `}{first.name}</span>
          {order.productCount > 1 && <strong>+{order.productCount - 1} más</strong>}
        </p>}
        <small><time dateTime={order.createdAt}>{date.format(new Date(order.createdAt))}</time>
          <span aria-hidden>·</span><span><span className="sr-only">Pedido </span>#{order.id.slice(0, 8).toUpperCase()}</span>
        </small>
      </div>
      <div className={styles.summary}>
        <span className={styles.status} data-status={status} aria-live="polite">
          <Icon aria-hidden />{labels[status]}
        </span>
        <strong className={styles.amount}>{money(order.totalCop)} <span>COP</span></strong>
      </div>
      <ChevronRight className={styles.arrow} aria-hidden />
      {order.latestShipmentUpdate && <div className={styles.update}>
        <MessageSquareText aria-hidden /><span>{order.latestShipmentUpdate}</span>
      </div>}
    </StoreLink>
  </li>;
}

export function OrderList({ orders }: { orders: Order[] }) {
  const [filter, setFilter] = useState<Filter>("Todos");
  return <>
    {orders.length > 1 && <div className={styles.filters} role="group" aria-label="Filtrar pedidos">
      {filters.map(option => <button key={option} type="button" aria-pressed={filter === option}
        onClick={() => setFilter(option)}>{option}</button>)}
    </div>}
    <ul className={styles.list} aria-label="Pedidos">
      {orders.map(order => <OrderRow key={order.id} order={order} filter={filter} />)}
    </ul>
    {filter !== "Todos" && <p className={styles.noMatches} role="status">No hay pedidos {filter.toLowerCase()}.</p>}
  </>;
}

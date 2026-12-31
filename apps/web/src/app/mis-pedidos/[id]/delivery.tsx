import type { OrderDetail } from "@ccraices/shared/orders";
import { ArrowUpRight, ChevronDown, History, House, MapPin, Package, PackageCheck, Truck } from "lucide-react";
import { fulfillmentLabels, OrderTracking } from "../../order-tracking";
import { Milestones } from "./milestones";
import styles from "./detail.module.css";

const milestones = [
  { stage: "preparing", label: "Preparación", Icon: Package },
  { stage: "ready", label: "Listo", Icon: PackageCheck },
  { stage: "shipped", label: "En camino", Icon: Truck },
  { stage: "delivered", label: "Entrega", Icon: House },
] as const;

const date = new Intl.DateTimeFormat("es-CO", {
  day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "America/Bogota",
});

export function Delivery({ order }: { order: OrderDetail }) {
  const approved = order.status === "payment_approved";
  const events = order.fulfillmentEvents;
  const current = events[0];
  const dispatch = events.find(event => event.stage === "shipped");
  const shipment = dispatch?.shipment;
  const latest = dispatch?.shipmentUpdates?.[0];
  const history = latest
    ? events.map(event => event === dispatch ? { ...event, shipmentUpdates: dispatch.shipmentUpdates?.slice(1) } : event)
    : events;
  const place = order.municipality === order.department ? order.municipality : `${order.municipality}, ${order.department}`;

  return <section className={styles.delivery} aria-label={approved ? "Seguimiento" : "Entrega"}>
    {approved ? <>
      <div className={styles.status}>
        <h2>{fulfillmentLabels[current?.stage ?? "awaiting_preparation"]}</h2>
        {current && <time dateTime={current.createdAt}>{date.format(new Date(current.createdAt))}</time>}
      </div>
      <Milestones label="Etapas del envío" steps={milestones} current={milestones.findIndex(step => step.stage === current?.stage)} />
      {latest && <div className={styles.update}>
        <strong>{current?.stage === "delivered" ? "Última novedad antes de la entrega" : "Última novedad"}</strong>
        <time dateTime={latest.createdAt}>{date.format(new Date(latest.createdAt))}</time>
        <p className="fulfillment-update">{latest.note}</p>
      </div>}
    </> : <h2>Entrega</h2>}
    <div className={styles.carrier}>
      <div>
        <strong>{shipment?.carrier ?? order.carrier}</strong>
        {shipment && <small>Guía <span>{shipment.trackingNumber}</span></small>}
        {order.carrierReference && <small>Ref. de cotización {order.carrierReference}</small>}
      </div>
      {shipment && <a className="btn primary" href={shipment.trackingUrl} target="_blank" rel="noopener noreferrer">
        Rastrear envío <ArrowUpRight aria-hidden />
      </a>}
    </div>
    <address className={styles.address}>
      <MapPin aria-hidden />
      <div>{order.addressLine}{order.addressDetails && `, ${order.addressDetails}`}<small>{place}</small></div>
    </address>
    {approved && events.length > 0 && <details className={styles.history}>
      <summary><History aria-hidden />Historial del envío<ChevronDown aria-hidden /></summary>
      <OrderTracking events={history} showGuide={false} />
    </details>}
  </section>;
}

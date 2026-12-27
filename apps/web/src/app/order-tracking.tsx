import type { FulfillmentEvent, FulfillmentStatus } from "@ccraices/shared/orders";

const labels = {
  awaiting_preparation: "Pendiente de preparación",
  preparing: "En preparación",
  ready: "Listo para despacho",
  shipped: "Despachado",
} satisfies Record<FulfillmentStatus, string>;

const date = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });

export function FulfillmentBadge({ status }: { status: FulfillmentStatus }) {
  return <span className="fulfillment-badge" data-status={status}>{labels[status]}</span>;
}

export function OrderTracking({ events }: { events: FulfillmentEvent[] }) {
  if (!events.length) return <p className="fulfillment-waiting">{labels.awaiting_preparation}.</p>;
  return <ol className="fulfillment-timeline">{events.map(event => <li key={event.stage}>
    <div>
      <strong>{labels[event.stage]}</strong>
      <time dateTime={event.createdAt}>{date.format(new Date(event.createdAt))}</time>
    </div>
    {event.shipment && <>
      <dl className="fulfillment-guide">
        <dt>Transportadora</dt><dd>{event.shipment.carrier}</dd>
        <dt>Guía</dt><dd>{event.shipment.trackingNumber}</dd>
      </dl>
      <a className="text-link" href={event.shipment.trackingUrl} target="_blank" rel="noopener noreferrer">Rastrear envío</a>
    </>}
  </li>)}</ol>;
}

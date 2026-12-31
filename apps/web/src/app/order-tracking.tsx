import type { FulfillmentEvent, FulfillmentStatus } from "@ccraices/shared/orders";

export const fulfillmentLabels = {
  awaiting_preparation: "Pendiente de preparación",
  preparing: "En preparación",
  ready: "Listo para despacho",
  shipped: "Despachado",
  delivered: "Entregado",
} satisfies Record<FulfillmentStatus, string>;

const date = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });

export function FulfillmentBadge({ status }: { status: FulfillmentStatus }) {
  return <span className="fulfillment-badge" data-status={status}>{fulfillmentLabels[status]}</span>;
}

export function OrderTracking({ events, showGuide = true }: { events: FulfillmentEvent[]; showGuide?: boolean }) {
  if (!events.length) return <p className="fulfillment-waiting">{fulfillmentLabels.awaiting_preparation}.</p>;
  return <ol className="fulfillment-timeline">{events.flatMap(event => [
    ...(event.shipmentUpdates ?? []).map(update => <li key={update.id}>
      <div>
        <strong>Novedad del envío</strong>
        <time dateTime={update.createdAt}>{date.format(new Date(update.createdAt))}</time>
      </div>
      <p className="fulfillment-update">{update.note}</p>
    </li>),
    <li key={event.stage}>
      <div>
        <strong>{fulfillmentLabels[event.stage]}</strong>
        <time dateTime={event.createdAt}>{date.format(new Date(event.createdAt))}</time>
      </div>
      {showGuide && event.shipment && <>
        <dl className="fulfillment-guide">
          <dt>Transportadora</dt><dd>{event.shipment.carrier}</dd>
          <dt>Guía</dt><dd>{event.shipment.trackingNumber}</dd>
        </dl>
        <a className="text-link" href={event.shipment.trackingUrl} target="_blank" rel="noopener noreferrer">Rastrear envío</a>
      </>}
    </li>,
  ])}</ol>;
}

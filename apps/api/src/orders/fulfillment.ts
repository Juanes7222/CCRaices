import type { FulfillmentEvent, FulfillmentStage, ShipmentUpdate } from "@ccraices/shared/orders";
import type { Carrier } from "@ccraices/shared/shipping";

export const fulfillmentFields = {
  stage: true, createdAt: true, carrier: true, trackingNumber: true, trackingUrl: true,
} as const;

export const fulfillmentOrder = { stage: "desc" } as const;
export const shipmentUpdateOrder = [{ createdAt: "desc" as const }, { requestId: "desc" as const }];
export const shipmentUpdateFields = { requestId: true, note: true, createdAt: true } as const;
export const fulfillmentDetailFields = {
  ...fulfillmentFields,
  shipmentUpdates: { select: shipmentUpdateFields, orderBy: shipmentUpdateOrder },
} as const;

export function readShipmentUpdate(row: { requestId: string; note: string; createdAt: Date }): ShipmentUpdate {
  return { id: row.requestId, note: row.note, createdAt: row.createdAt.toISOString() };
}

export const carrierDomains = {
  Servientrega: "servientrega.com",
  "Inter Rapidísimo": "interrapidisimo.com",
  Coordinadora: "coordinadora.com",
} as const satisfies Record<Carrier, string>;

export function readFulfillmentEvent(row: {
  stage: FulfillmentStage;
  createdAt: Date;
  carrier: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  shipmentUpdates?: Parameters<typeof readShipmentUpdate>[0][];
}): FulfillmentEvent {
  const { carrier, trackingNumber, trackingUrl } = row;
  return {
    stage: row.stage,
    createdAt: row.createdAt.toISOString(),
    shipment: carrier && trackingNumber && trackingUrl && Object.hasOwn(carrierDomains, carrier)
      ? { carrier: carrier as Carrier, trackingNumber, trackingUrl }
      : null,
    shipmentUpdates: row.shipmentUpdates?.map(readShipmentUpdate),
  };
}

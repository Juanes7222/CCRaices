import type { FulfillmentEvent, FulfillmentStage } from "@ccraices/shared/orders";
import type { Carrier } from "@ccraices/shared/shipping";

export const fulfillmentFields = {
  stage: true, createdAt: true, carrier: true, trackingNumber: true, trackingUrl: true,
} as const;

export const fulfillmentOrder = { stage: "desc" } as const;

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
}): FulfillmentEvent {
  const { carrier, trackingNumber, trackingUrl } = row;
  return {
    stage: row.stage,
    createdAt: row.createdAt.toISOString(),
    shipment: carrier && trackingNumber && trackingUrl && Object.hasOwn(carrierDomains, carrier)
      ? { carrier: carrier as Carrier, trackingNumber, trackingUrl }
      : null,
  };
}

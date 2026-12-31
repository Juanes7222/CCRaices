import type { OrderDetail, OrderSummary, SimulatedPaymentOutcome } from "@ccraices/shared/orders";
import type { ShippingQuote } from "@ccraices/shared/shipping";
import { Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { z } from "zod";
import { CatalogDatabase } from "../catalog/catalog.database";
import { orderStatus, reservationFields } from "./order-state";
import { fulfillmentDetailFields, fulfillmentOrder, readFulfillmentEvent, shipmentUpdateOrder } from "./fulfillment";
import { pqrsSummaryFields, returnProgressFields, summarizePqrs, summarizeReturnDecision, summarizeReturnProgress } from "../support/pqrs-summary";
import { refundReceiptFile } from "../support/pqrs-returns";

const fields = {
  orderId: true,
  storeNameSnapshot: true,
  ...reservationFields,
  shippingQuote: { select: { storeSlug: true, subtotalCop: true, freightCop: true } },
  order: { select: { createdAt: true } },
  fulfillmentEvents: { orderBy: fulfillmentOrder, take: 1, select: {
    stage: true, shipmentUpdates: { select: { note: true }, orderBy: shipmentUpdateOrder, take: 1 },
  } },
} as const;

function summarize(row: {
  orderId: string;
  storeNameSnapshot: string | null;
  stockHoldUntil: Date;
  simulatedPayments: { outcome: SimulatedPaymentOutcome }[];
  cancellation: { createdAt: Date } | null;
  shippingQuote: { storeSlug: string; subtotalCop: unknown; freightCop: unknown };
  order: { createdAt: Date };
  fulfillmentEvents: { stage: NonNullable<OrderSummary["fulfillmentStatus"]>; shipmentUpdates: { note: string }[] }[];
}, now: Date): OrderSummary {
  const subtotalCop = Number(row.shippingQuote.subtotalCop);
  const freightCop = Number(row.shippingQuote.freightCop);
  return {
    id: row.orderId,
    storeId: row.shippingQuote.storeSlug,
    storeName: row.storeNameSnapshot ?? row.shippingQuote.storeSlug,
    createdAt: row.order.createdAt.toISOString(),
    stockHoldUntil: row.stockHoldUntil.toISOString(),
    status: orderStatus(row, now),
    fulfillmentStatus: row.fulfillmentEvents[0]?.stage ?? null,
    latestShipmentUpdate: row.fulfillmentEvents[0]?.shipmentUpdates[0]?.note ?? null,
    subtotalCop, freightCop,
    totalCop: (Math.round(subtotalCop * 100) + Math.round(freightCop * 100)) / 100,
  };
}

@Injectable()
export class OrderHistoryService {
  constructor(private readonly database: CatalogDatabase) {}

  private get client() {
    if (!this.database.client) throw new ServiceUnavailableException("El historial de pedidos no está disponible.");
    return this.database.client;
  }

  async list(customerId: string): Promise<OrderSummary[]> {
    const rows = await this.client.orderConfirmation.findMany({
      where: { customerId },
      select: fields,
      orderBy: [{ order: { createdAt: "desc" } }, { orderId: "desc" }],
    });
    const now = new Date();
    return rows.map(row => summarize(row, now));
  }

  async detail(customerId: string, id: string): Promise<OrderDetail> {
    if (!z.uuid().safeParse(id).success) throw new NotFoundException("Pedido no encontrado.");
    const row = await this.client.orderConfirmation.findUnique({
      where: { orderId: id, customerId },
      select: {
        ...fields,
        addressLine: true,
        addressDetails: true,
        fulfillmentEvents: { orderBy: fulfillmentOrder, select: fulfillmentDetailFields },
        pqrsCases: { where: { customerId, kind: "return" }, orderBy: [{ createdAt: "desc" }, { number: "desc" }], select: {
          ...pqrsSummaryFields, id: true, orderLineId: true, returnProgress: { select: returnProgressFields },
          activities: { where: { response: { not: null } }, orderBy: { revision: "desc" },
            select: { response: true, returnOutcome: true, createdAt: true } },
        } },
        shippingQuote: { select: { ...fields.shippingQuote.select, snapshot: true } },
        order: { select: { createdAt: true, lines: {
          orderBy: [{ skuSnapshot: "asc" }, { id: "asc" }],
          select: { id: true, skuSnapshot: true, nameSnapshot: true, variantSnapshot: true, unitPriceCop: true, quantity: true },
        } } },
      },
    });
    if (!row) throw new NotFoundException("Pedido no encontrado.");

    const { department, municipality, carrier, carrierReference } = row.shippingQuote.snapshot as unknown as ShippingQuote;
    return {
      ...summarize(row, new Date()),
      addressLine: row.addressLine,
      addressDetails: row.addressDetails,
      department, municipality, carrier, carrierReference,
      fulfillmentEvents: row.fulfillmentEvents.map(readFulfillmentEvent),
      lines: row.order.lines.map(line => ({
        id: line.id, sku: line.skuSnapshot, name: line.nameSnapshot, variant: line.variantSnapshot,
        price: Number(line.unitPriceCop), count: line.quantity,
      })),
      returnRequests: row.pqrsCases.map(item => ({
        ...summarizePqrs(item), id: item.id, orderLineId: item.orderLineId,
        response: item.activities[0]?.returnOutcome ? null : item.activities[0]?.response ?? null,
        decision: summarizeReturnDecision(item.activities.find(activity => activity.returnOutcome !== null)),
        progress: summarizeReturnProgress(item.returnProgress),
      })),
    };
  }

  refundReceipt(customerId: string, orderId: string, caseId: string) {
    return refundReceiptFile(this.client, caseId, { orderId, customerId });
  }
}

import type { OrderDetail, OrderSummary, SimulatedPaymentOutcome } from "@ccraices/shared/orders";
import type { ShippingQuote } from "@ccraices/shared/shipping";
import { Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { z } from "zod";
import { CatalogDatabase } from "../catalog/catalog.database";
import { orderStatus } from "./order-state";

const fields = {
  orderId: true,
  storeNameSnapshot: true,
  stockHoldUntil: true,
  simulatedPayments: { select: { outcome: true } },
  shippingQuote: { select: { storeSlug: true, subtotalCop: true, freightCop: true } },
  order: { select: { createdAt: true } },
} as const;

function summarize(row: {
  orderId: string;
  storeNameSnapshot: string | null;
  stockHoldUntil: Date;
  simulatedPayments: { outcome: SimulatedPaymentOutcome }[];
  shippingQuote: { storeSlug: string; subtotalCop: unknown; freightCop: unknown };
  order: { createdAt: Date };
}, now: Date): OrderSummary {
  const subtotalCop = Number(row.shippingQuote.subtotalCop);
  const freightCop = Number(row.shippingQuote.freightCop);
  return {
    id: row.orderId,
    storeId: row.shippingQuote.storeSlug,
    storeName: row.storeNameSnapshot ?? row.shippingQuote.storeSlug,
    createdAt: row.order.createdAt.toISOString(),
    stockHoldUntil: row.stockHoldUntil.toISOString(),
    status: orderStatus(row.stockHoldUntil, row.simulatedPayments, now),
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
        shippingQuote: { select: { ...fields.shippingQuote.select, snapshot: true } },
        order: { select: { createdAt: true, lines: {
          orderBy: [{ skuSnapshot: "asc" }, { id: "asc" }],
          select: { skuSnapshot: true, nameSnapshot: true, variantSnapshot: true, unitPriceCop: true, quantity: true },
        } } },
      },
    });
    if (!row) throw new NotFoundException("Pedido no encontrado.");

    const { department, municipality, carrier } = row.shippingQuote.snapshot as unknown as ShippingQuote;
    return {
      ...summarize(row, new Date()),
      addressLine: row.addressLine,
      addressDetails: row.addressDetails,
      department, municipality, carrier,
      lines: row.order.lines.map(line => ({
        sku: line.skuSnapshot, name: line.nameSnapshot, variant: line.variantSnapshot,
        price: Number(line.unitPriceCop), count: line.quantity,
      })),
    };
  }
}

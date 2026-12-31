import type { FulfillmentStage, FulfillmentStatus, ShipmentFileKind, SupplierOrderDetail, SupplierOrders } from "@ccraices/shared/orders";
import type { Carrier, ShippingQuote } from "@ccraices/shared/shipping";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { CatalogDatabase } from "../catalog/catalog.database";
import {
  carrierDomains, fulfillmentDetailFields, fulfillmentFields, fulfillmentOrder, readFulfillmentEvent,
  readShipmentUpdate, shipmentUpdateFields,
} from "../orders/fulfillment";
import { databaseTime, lockStoreCheckout } from "../orders/order-state";
import { pqrsSummaryFields, summarizePqrs } from "../support/pqrs-summary";
import { scanUpload } from "../uploads/scan";
import { lockSupplierAccount, supplierDemoDatabase } from "./supplier-access";
import { salesReport } from "./sales-report";
import { parseShipmentRecords, shipmentFileKind, type ShipmentUploads } from "./supplier-shipment-records";

const orderAccess = { permissions: { hasSome: ["owner", "orders"] } };
const activeOrderMembership = (customerId: string) => ({
  ...orderAccess, customerId, revokedAt: null, acceptedAt: { not: null },
});
const pageSize = 25;
const filter = z.enum(["awaiting_preparation", "preparing", "ready", "shipped", "delivered"]).optional();
const pageNumber = z.string().regex(/^\d{1,4}$/).transform(Number).pipe(z.number().int().min(1)).optional();
const requestId = z.uuidv4();
const transition = z.discriminatedUnion("stage", [
  z.strictObject({ requestId, stage: z.literal("preparing") }),
  z.strictObject({ requestId, stage: z.literal("ready") }),
  z.strictObject({ requestId, stage: z.literal("delivered") }),
  z.strictObject({
    requestId, stage: z.literal("shipped"),
    trackingNumber: z.string().trim().min(3).max(80).regex(/^[\p{L}\p{N}][\p{L}\p{N} .\-_/]*$/u),
    trackingUrl: z.string().trim().max(2048).url(),
  }),
]);
const shipmentUpdate = z.strictObject({
  requestId,
  note: z.string().trim().overwrite(value => value.replace(/\r\n?/g, "\n")).min(3).max(500)
    .regex(/^[^\u0000-\u0008\u000b-\u001f\u007f]+$/u),
});
const nextStage: Record<FulfillmentStatus, FulfillmentStage | null> = {
  awaiting_preparation: "preparing",
  preparing: "ready",
  ready: "shipped",
  shipped: "delivered",
  delivered: null,
};

type OrderMembershipTransaction = Pick<NonNullable<CatalogDatabase["client"]>, "$queryRaw" | "supplierMembership">;

async function lockOrderMembership(tx: OrderMembershipTransaction, customerId: string, membershipId: string, storeId: string) {
  await lockSupplierAccount(tx, customerId);
  const access = await tx.supplierMembership.findUnique({
    where: { ...activeOrderMembership(customerId), id: membershipId, storeId }, select: { id: true },
  });
  if (!access) throw new ForbiddenException("Tu acceso a esta tienda cambió.");
}

const summaryFields = {
  orderId: true,
  order: { select: { createdAt: true } },
  shippingQuote: { select: { subtotalCop: true } },
  fulfillmentEvents: { select: { stage: true }, orderBy: fulfillmentOrder, take: 1 },
} as const;

function scopedOrders(storeId: string) {
  return {
    order: { storeId },
    simulatedPayments: { some: { outcome: "approved" as const } },
    cancellation: null,
  };
}

function ordersAtStage(storeId: string, status?: FulfillmentStatus) {
  // Events accumulate in order. Exclude orders that already reached the following stage.
  const next = status && nextStage[status];
  const fulfillmentEvents = !status ? undefined : status === "awaiting_preparation"
    ? { none: {} }
    : { some: { stage: status }, ...(next && { none: { stage: next } }) };
  return { ...scopedOrders(storeId), fulfillmentEvents };
}

function summarize(row: {
  orderId: string; order: { createdAt: Date }; shippingQuote: { subtotalCop: unknown };
  fulfillmentEvents: { stage: FulfillmentStage }[];
}) {
  const fulfillmentStatus: FulfillmentStatus = row.fulfillmentEvents[0]?.stage ?? "awaiting_preparation";
  return {
    id: row.orderId, createdAt: row.order.createdAt.toISOString(), fulfillmentStatus,
    subtotalCop: Number(row.shippingQuote.subtotalCop),
  };
}

function officialTrackingUrl(link: string, carrier: Carrier) {
  const url = new URL(link);
  const domain = carrierDomains[carrier];
  if (!domain || url.protocol !== "https:" || url.port || url.username || url.password
    || (url.hostname !== domain && !url.hostname.endsWith("." + domain)) || url.href.length > 2048) {
    throw new BadRequestException("Usa un enlace HTTPS del sitio oficial de la transportadora.");
  }
  return url.href;
}

@Injectable()
export class SupplierOrdersService {
  constructor(private readonly database: CatalogDatabase) {}

  private async access(customerId: string) {
    const db = await supplierDemoDatabase(this.database.client);
    const membership = await db.supplierMembership.findFirst({
      where: activeOrderMembership(customerId),
      select: { id: true, storeId: true, store: { select: { name: true, slug: true } } },
    });
    if (!membership) throw new ForbiddenException("Esta cuenta no tiene acceso a una tienda como proveedor.");
    return { db, membershipId: membership.id, storeId: membership.storeId, storeName: membership.store.name, storeSlug: membership.store.slug };
  }

  async report(customerId: string, query: unknown) {
    const { db, storeId, storeSlug, storeName } = await this.access(customerId);
    return salesReport(db, query, { id: storeId, slug: storeSlug, name: storeName });
  }

  async summary(customerId: string) {
    const { db, storeId } = await this.access(customerId);
    const [awaiting_preparation, preparing, ready] = await db.$transaction(
      (["awaiting_preparation", "preparing", "ready"] as const).map(status =>
        db.orderConfirmation.count({ where: ordersAtStage(storeId, status) })),
      { isolationLevel: "RepeatableRead" },
    );
    return { awaiting_preparation, preparing, ready };
  }

  async list(customerId: string, pageInput: unknown, statusInput?: unknown): Promise<SupplierOrders> {
    const parsed = pageNumber.safeParse(pageInput);
    if (!parsed.success) throw new BadRequestException("La página no es válida.");
    const page = parsed.data ?? 1;
    const parsedStatus = filter.safeParse(statusInput);
    if (!parsedStatus.success) throw new BadRequestException("El estado no es válido.");
    const status = parsedStatus.data;
    const { db, storeId, storeName, storeSlug } = await this.access(customerId);
    const rows = await db.orderConfirmation.findMany({
      where: ordersAtStage(storeId, status),
      select: summaryFields,
      orderBy: [{ order: { createdAt: "desc" } }, { orderId: "desc" }],
      skip: (page - 1) * pageSize, take: pageSize + 1,
    });
    return { storeName, storeSlug, page, hasMore: rows.length > pageSize, orders: rows.slice(0, pageSize).map(summarize) };
  }

  async detail(customerId: string, orderId: string): Promise<SupplierOrderDetail> {
    if (!z.uuid().safeParse(orderId).success) throw new NotFoundException("Pedido no encontrado.");
    const { db, storeId, storeName } = await this.access(customerId);
    const row = await db.orderConfirmation.findUnique({
      where: { orderId, ...scopedOrders(storeId) },
      select: {
        ...summaryFields, addressLine: true, addressDetails: true,
        shippingQuote: { select: { subtotalCop: true, snapshot: true } },
        fulfillmentEvents: { orderBy: fulfillmentOrder, select: {
          ...fulfillmentDetailFields,
          shipmentRecords: { select: { kind: true, actualCostCop: true, name: true, createdAt: true } },
        } },
        pqrsCases: {
          where: { kind: "return", orderLineId: { not: null } },
          orderBy: [{ createdAt: "desc" }, { number: "desc" }],
          select: {
            ...pqrsSummaryFields,
            orderLine: { select: { nameSnapshot: true, variantSnapshot: true } },
            activities: { where: { returnOutcome: { not: null } }, orderBy: { revision: "desc" }, take: 1,
              select: { returnOutcome: true, createdAt: true } },
            returnProgress: { select: { step: true, createdAt: true } },
          },
        },
        order: { select: { createdAt: true, lines: {
          orderBy: [{ skuSnapshot: "asc" }, { id: "asc" }],
          select: { skuSnapshot: true, nameSnapshot: true, variantSnapshot: true, unitPriceCop: true, quantity: true },
        } } },
      },
    });
    if (!row) throw new NotFoundException("Pedido no encontrado.");
    const { department, municipality, carrier } = row.shippingQuote.snapshot as unknown as ShippingQuote;
    const records = row.fulfillmentEvents.find(event => event.stage === "shipped")?.shipmentRecords ?? [];
    const actualCost = records.find(record => record.kind === "actual_cost");
    const file = (kind: ShipmentFileKind) => {
      const record = records.find(item => item.kind === kind);
      return record?.name ? { name: record.name, createdAt: record.createdAt.toISOString() } : null;
    };
    return {
      ...summarize(row), storeName, department, municipality, carrier,
      addressLine: row.addressLine, addressDetails: row.addressDetails,
      lines: row.order.lines.map(line => ({
        sku: line.skuSnapshot, name: line.nameSnapshot, variant: line.variantSnapshot,
        price: Number(line.unitPriceCop), count: line.quantity,
      })),
      fulfillmentEvents: row.fulfillmentEvents.map(readFulfillmentEvent),
      returnRequests: row.pqrsCases.map(item => ({
        ...summarizePqrs(item),
        product: [item.orderLine?.nameSnapshot, item.orderLine?.variantSnapshot].filter(Boolean).join(", "),
        outcome: item.activities[0]?.returnOutcome ?? null,
        decidedAt: item.activities[0]?.createdAt.toISOString() ?? null,
        receivedAt: item.returnProgress.find(event => event.step === "received")?.createdAt.toISOString() ?? null,
        refundedAt: item.returnProgress.find(event => event.step === "refunded")?.createdAt.toISOString() ?? null,
      })),
      shipmentRecords: {
        actualCostCop: actualCost?.actualCostCop?.toNumber() ?? null,
        actualCostRecordedAt: actualCost?.createdAt.toISOString() ?? null,
        carrierReceipt: file("carrier_receipt"), deliveryEvidence: file("delivery_evidence"),
      },
    };
  }

  async recordShipment(customerId: string, orderId: string, body: unknown, files: ShipmentUploads = {}) {
    if (!z.uuid().safeParse(orderId).success) throw new NotFoundException("Pedido no encontrado.");
    const { db, storeId, storeSlug, membershipId } = await this.access(customerId);
    const where = { orderId_stage: { orderId, stage: "shipped" as const }, confirmation: scopedOrders(storeId) };
    const shipment = await db.orderFulfillmentEvent.findUnique({ where, select: { orderId: true } });
    if (!shipment) throw new NotFoundException("El despacho no está disponible.");

    const records = parseShipmentRecords(body, files);
    for (const record of records) {
      if (record.kind !== "actual_cost") await scanUpload(record.content);
    }
    return db.$transaction(async tx => {
      await lockOrderMembership(tx, customerId, membershipId, storeId);
      await lockStoreCheckout(tx, storeSlug);
      if (!await tx.orderFulfillmentEvent.findUnique({ where, select: { orderId: true } })) {
        throw new NotFoundException("El despacho no está disponible.");
      }

      const saved = await tx.orderShipmentRecord.findMany({
        where: { orderId, kind: { in: records.map(record => record.kind) } },
        select: { kind: true, actualCostCop: true, name: true, content: true },
      });
      const pending = records.filter(record => {
        const existing = saved.find(item => item.kind === record.kind);
        if (!existing) return true;
        const same = record.kind === "actual_cost"
          ? existing.actualCostCop?.toNumber() === record.actualCostCop
          : existing.name === record.name && existing.content && Buffer.from(existing.content).equals(record.content);
        if (!same) throw new ConflictException("Ese dato de envío ya está guardado. Actualiza el pedido.");
        return false;
      });
      if (pending.length) {
        const createdAt = await databaseTime(tx);
        await tx.orderShipmentRecord.createMany({ data: pending.map(record => ({ ...record, orderId, actorId: customerId, createdAt })) });
      }
      return { saved: true };
    }, { isolationLevel: "ReadCommitted" });
  }

  async shipmentFile(customerId: string, orderId: string, fileKind: string) {
    const kind = shipmentFileKind.safeParse(fileKind);
    if (!z.uuid().safeParse(orderId).success || !kind.success) throw new NotFoundException("Archivo no encontrado.");
    const { db, storeId } = await this.access(customerId);
    const scope = scopedOrders(storeId);
    const file = await db.orderShipmentRecord.findUnique({
      where: { orderId_kind: { orderId, kind: kind.data }, shipment: { confirmation: {
        ...scope, order: { ...scope.order, store: { suppliers: { some: activeOrderMembership(customerId) } } },
      } } },
      select: { name: true, byteSize: true, content: true },
    });
    if (!file?.name || !file.byteSize || !file.content) throw new NotFoundException("Archivo no encontrado.");
    return { name: file.name, byteSize: file.byteSize, content: file.content };
  }

  async addShipmentUpdate(customerId: string, orderId: string, body: unknown) {
    if (!z.uuid().safeParse(orderId).success) throw new NotFoundException("Pedido no encontrado.");
    const parsed = shipmentUpdate.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Escribe una novedad de entre 3 y 500 caracteres.");
    const { requestId, note } = parsed.data;
    const { db, storeId, storeSlug, membershipId } = await this.access(customerId);
    return db.$transaction(async tx => {
      await lockOrderMembership(tx, customerId, membershipId, storeId);
      await lockStoreCheckout(tx, storeSlug);
      const order = await tx.orderConfirmation.findUnique({ where: { orderId, ...scopedOrders(storeId) }, select: {
        fulfillmentEvents: summaryFields.fulfillmentEvents,
      } });
      if (!order) throw new NotFoundException("Pedido no encontrado.");
      const saved = await tx.orderShipmentUpdate.findUnique({
        where: { orderId_requestId: { orderId, requestId } }, select: { ...shipmentUpdateFields, actorId: true },
      });
      if (saved) {
        if (saved.actorId === customerId && saved.note === note) return readShipmentUpdate(saved);
        throw new ConflictException("Esa novedad ya se registró con otros datos. Actualiza el pedido.");
      }
      if (order.fulfillmentEvents[0]?.stage !== "shipped") {
        throw new ConflictException("Solo puedes registrar novedades después del despacho y antes de confirmar la entrega.");
      }
      const update = await tx.orderShipmentUpdate.create({
        data: { orderId, requestId, note, actorId: customerId, createdAt: await databaseTime(tx) },
        select: shipmentUpdateFields,
      });
      return readShipmentUpdate(update);
    }, { isolationLevel: "ReadCommitted" });
  }

  async advance(customerId: string, orderId: string, body: unknown) {
    if (!z.uuid().safeParse(orderId).success) throw new NotFoundException("Pedido no encontrado.");
    const parsed = transition.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Revisa el estado, el número de guía y el enlace de seguimiento.");
    const { db, storeId, membershipId } = await this.access(customerId);
    const where = { orderId, ...scopedOrders(storeId) };
    const input = parsed.data;
    return db.$transaction(async tx => {
      await lockOrderMembership(tx, customerId, membershipId, storeId);
      const owned = await tx.orderConfirmation.findUnique({ where, select: {
        shippingQuote: { select: { storeSlug: true, snapshot: true } },
      } });
      if (!owned) throw new NotFoundException("Pedido no encontrado.");
      await lockStoreCheckout(tx, owned.shippingQuote.storeSlug);
      const order = await tx.orderConfirmation.findUnique({ where, select: {
        fulfillmentEvents: { select: { ...fulfillmentFields, requestId: true, actorId: true }, orderBy: fulfillmentOrder },
      } });
      if (!order) throw new NotFoundException("Pedido no encontrado.");
      const { carrier } = owned.shippingQuote.snapshot as unknown as ShippingQuote;
      const shipment = input.stage === "shipped" ? {
        carrier, trackingNumber: input.trackingNumber, trackingUrl: officialTrackingUrl(input.trackingUrl, carrier),
      } : { carrier: null, trackingNumber: null, trackingUrl: null };
      const saved = order.fulfillmentEvents.find(event => event.requestId === input.requestId);
      if (saved) {
        if (saved.actorId === customerId && saved.stage === input.stage
          && saved.trackingNumber === shipment.trackingNumber && saved.trackingUrl === shipment.trackingUrl) {
          return readFulfillmentEvent(saved);
        }
        throw new ConflictException("Ese envío ya se registró con otros datos. Actualiza el pedido.");
      }
      const current = order.fulfillmentEvents[0]?.stage ?? "awaiting_preparation";
      if (nextStage[current] !== input.stage) {
        throw new ConflictException("El pedido cambió o el paso aún no está disponible. Actualiza el pedido.");
      }
      const deliveryEvidenceKind = input.stage === "delivered" ? "delivery_evidence" : null;
      if (deliveryEvidenceKind && !await tx.orderShipmentRecord.findUnique({
        where: { orderId_kind: { orderId, kind: deliveryEvidenceKind } }, select: { orderId: true },
      })) {
        throw new ConflictException("Guarda la evidencia de entrega antes de confirmar.");
      }
      const event = await tx.orderFulfillmentEvent.create({
        data: { ...shipment, orderId, requestId: input.requestId, stage: input.stage, actorId: customerId, deliveryEvidenceKind,
          createdAt: await databaseTime(tx) },
        select: fulfillmentFields,
      });
      return readFulfillmentEvent(event);
    }, { isolationLevel: "ReadCommitted" });
  }
}

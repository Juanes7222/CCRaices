import { randomUUID } from "node:crypto";
import type { ConfirmOrderRequest, ConfirmOrderResult, OrderReceipt, OrderStatus } from "@ccraices/shared/orders";
import type { ShippingQuote } from "@ccraices/shared/shipping";
import {
  BadRequestException, ConflictException, HttpException, Injectable, Logger,
  NotFoundException, ServiceUnavailableException,
} from "@nestjs/common";
import { z } from "zod";
import { CatalogDatabase } from "../catalog/catalog.database";
import { CatalogService } from "../catalog/catalog.service";
import { removeConfirmedLines } from "../customers/customer-cart.service";
import { addressText, saveCustomerAddress } from "../customers/customer-addresses.service";
import { calculateQuote } from "../shipping/quote";
import { readFreight, saveQuote } from "../shipping/shipping-quotes";
import { databaseTime, lockStoreCheckout, orderStatus, reservationFields } from "./order-state";

const checkoutWindowMs = 30 * 60 * 1000;
const termsVersion = "demo-v1";
const confirmationSchema = z.strictObject({
  quoteId: z.uuid(),
  addressLine: addressText.min(6),
  addressDetails: addressText.optional(),
  saveAddress: z.boolean().optional(),
  acceptedDemoConditions: z.literal(true),
});

type Client = NonNullable<CatalogDatabase["client"]>;
type Transaction = Pick<Client, "$queryRaw" | "$executeRaw" | "orderConfirmation" | "shippingSettings" | "savedCustomerCart" | "savedCustomerAddress">;

class RetryConfirmation extends Error {}

function failureCodes(error: unknown) {
  const prisma = error as {
    code?: unknown;
    meta?: { code?: unknown; driverAdapterError?: { cause?: { originalCode?: unknown; kind?: unknown } } };
  } | null;
  const driver = prisma?.meta?.driverAdapterError?.cause;
  const prismaCode = typeof prisma?.code === "string" ? prisma.code : "";
  const sqlCode = driver?.originalCode ?? prisma?.meta?.code;
  return { prismaCode, sqlCode, writeConflict: driver?.kind === "TransactionWriteConflict" };
}

function makeReceipt(id: string, quote: ShippingQuote, stockHoldUntil: Date, status: OrderStatus): OrderReceipt {
  return {
    id,
    storeId: quote.storeId,
    subtotalCop: quote.subtotalCop,
    freightCop: quote.freightCop,
    totalCop: quote.totalCop,
    stockHoldUntil: stockHoldUntil.toISOString(),
    status,
  };
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(private readonly catalog: CatalogService, private readonly database: CatalogDatabase) {}

  async confirm(customerId: string, body: unknown): Promise<ConfirmOrderResult> {
    const parsed = confirmationSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Revisa la dirección y confirma las condiciones del pedido de prueba.");

    const client = this.database.client;
    if (client) {
      // Retrying a transaction conflict rechecks the quote and stock.
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          return await client.$transaction(tx => this.confirmInTransaction(tx, customerId, parsed.data), {
            isolationLevel: "ReadCommitted",
          });
        } catch (error) {
          if (error instanceof HttpException) throw error;
          const { prismaCode, sqlCode, writeConflict } = failureCodes(error);
          if (error instanceof RetryConfirmation || prismaCode === "P2034" || writeConflict || sqlCode === "40001" || sqlCode === "40P01") continue;
          this.logger.error("No se pudo guardar el pedido de prueba.", { prismaCode, sqlCode });
          break;
        }
      }
    }
    throw new ServiceUnavailableException("No pudimos confirmar el pedido. Puedes reintentar la misma confirmación.");
  }

  private async confirmInTransaction(tx: Transaction, customerId: string, request: ConfirmOrderRequest): Promise<ConfirmOrderResult> {
    const [saved] = await tx.$queryRaw<{ snapshot: ShippingQuote; storeSlug: string; createdAt: Date }[]>`
      SELECT snapshot, store_slug AS "storeSlug", created_at AS "createdAt"
      FROM public.shipping_quotes
      WHERE id = ${request.quoteId}::uuid AND current_database() = 'ccraices_demo'
    `;
    if (!saved) throw new NotFoundException("La cotización no está disponible. Revisa el envío de nuevo.");
    await lockStoreCheckout(tx, saved.storeSlug);
    const now = await databaseTime(tx);

    const existing = await tx.orderConfirmation.findUnique({
      where: { shippingQuoteId: request.quoteId },
      select: {
        ...reservationFields, orderId: true, customerId: true, addressLine: true, addressDetails: true,
      },
    });
    if (existing) {
      if (existing.customerId !== customerId) throw new NotFoundException("La cotización no está disponible. Revisa el envío de nuevo.");
      if (existing.addressLine !== request.addressLine || existing.addressDetails !== (request.addressDetails ?? null)) {
        throw new ConflictException("Esta cotización ya se confirmó con otra dirección.");
      }
      const status = orderStatus(existing, now);
      return { order: makeReceipt(existing.orderId, saved.snapshot, existing.stockHoldUntil, status) };
    }

    const previous = saved.snapshot;
    const catalog = await this.catalog.read(tx);
    const store = catalog.stores.find(item => item.id === previous.storeId);
    if (!store) throw new ConflictException("La tienda ya no está disponible.");
    const products = new Map(catalog.products.map(item => [item.sku, item]));
    const lines = previous.lines.map(line => {
      const product = products.get(line.sku);
      if (!product || product.storeId !== previous.storeId || !product.weight || !product.packedWeight) {
        throw new ConflictException("Una pieza ya no está disponible para este envío. Revisa el carrito.");
      }
      return { ...line, price: product.price, weight: product.weight, packedWeight: product.packedWeight };
    });
    const quote = calculateQuote({ ...previous, lines }, catalog, await readFreight(tx));
    const productChanged = lines.some((line, index) => {
      const old = previous.lines[index];
      return line.price !== old.price || line.weight !== old.weight || line.packedWeight !== old.packedWeight;
    });
    const expired = now.getTime() - saved.createdAt.getTime() >= checkoutWindowMs;
    if (productChanged || quote.freightCop !== previous.freightCop || expired) {
      await saveQuote(tx, quote);
      return {
        quote,
        notice: expired ? "La cotización se actualizó. Revisa el resumen antes de confirmar."
          : "Cambiaron las condiciones del envío o de algún producto. Revisa el total actualizado antes de confirmar.",
      };
    }

    const orderId = randomUUID();
    const stockHoldUntil = new Date(now.getTime() + checkoutWindowMs);
    const orders = await tx.$executeRaw`
      INSERT INTO public.orders (id, store_id)
      SELECT ${orderId}::uuid, store_id FROM public.public_catalog_projection
      WHERE store_slug = ${quote.storeId}
      LIMIT 1
    `;
    if (orders !== 1) throw new ConflictException("La tienda ya no está disponible.");

    const inserted = await tx.$executeRaw`
      WITH requested AS (
        SELECT *, SUM(count) OVER (PARTITION BY sku) AS total_count
        FROM jsonb_to_recordset(${JSON.stringify(quote.lines)}::jsonb)
          AS input(sku text, variant text, count integer, price numeric, weight numeric, "packedWeight" numeric)
      )
      INSERT INTO public.order_lines
        (order_id, store_id, product_id, product_version_id, sku_snapshot, name_snapshot, variant_snapshot, unit_price_cop, quantity)
      SELECT ${orderId}::uuid, item.store_id, item.product_id, item.product_version_id,
        item.sku, item.name, line.variant, item.price_cop, line.count
      FROM requested AS line
      JOIN public.public_catalog_projection AS item ON item.sku = line.sku AND item.store_slug = ${quote.storeId}
      WHERE item.available_stock >= line.total_count AND item.price_cop = line.price
        AND item.weight_kg = line.weight AND item.packed_weight_kg = line."packedWeight"
        AND (item.variants @> jsonb_build_array(jsonb_build_object('label', line.variant))
          OR (item.variants = '[]'::jsonb AND line.variant = 'Estándar'))
    `;
    if (inserted !== quote.lines.length) throw new ConflictException("El catálogo cambió. Revisa el carrito.");

    const confirmation = await tx.$executeRaw`
      INSERT INTO public.order_confirmations
        (order_id, shipping_quote_id, address_line, address_details, terms_version, stock_hold_until, customer_id, store_name_snapshot)
      VALUES (${orderId}::uuid, ${request.quoteId}::uuid, ${request.addressLine}, ${request.addressDetails ?? null},
        ${termsVersion}, ${stockHoldUntil}, ${customerId}::uuid, ${store.name})
      ON CONFLICT (shipping_quote_id) DO NOTHING
    `;
    if (!confirmation) throw new RetryConfirmation();
    if (request.saveAddress) {
      await saveCustomerAddress(tx, customerId, {
        departmentCode: quote.departmentCode,
        municipalityCode: quote.municipalityCode,
        addressLine: request.addressLine,
        addressDetails: request.addressDetails ?? "",
      });
    }
    await removeConfirmedLines(tx, customerId, quote);
    return { order: makeReceipt(orderId, quote, stockHoldUntil, "pending_payment") };
  }
}

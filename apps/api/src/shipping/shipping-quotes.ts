import type { ShippingQuote } from "@ccraices/shared/shipping";
import { ServiceUnavailableException } from "@nestjs/common";
import type { CatalogDatabase } from "../catalog/catalog.database";

type QuoteClient = Pick<NonNullable<CatalogDatabase["client"]>, "$executeRaw" | "shippingSettings">;

export async function readFreight(client: QuoteClient) {
  const settings = await client.shippingSettings.findUnique({ where: { id: 1 }, select: { freightCop: true } });
  if (!settings) throw new ServiceUnavailableException("La tarifa de envío no está disponible.");
  return settings.freightCop;
}

export async function saveQuote(client: QuoteClient, quote: ShippingQuote) {
  const rows = await client.$executeRaw`
    INSERT INTO public.shipping_quotes (id, store_slug, subtotal_cop, freight_cop, snapshot)
    SELECT ${quote.id}::uuid, ${quote.storeId}, ${quote.subtotalCop}, ${quote.freightCop}, ${JSON.stringify(quote)}::jsonb
    WHERE current_database() = 'ccraices_demo'
  `;
  if (rows !== 1) throw new ServiceUnavailableException("La cotización de demostración no está disponible.");
}

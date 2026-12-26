import type { CustomerCart } from "@ccraices/shared/customers";
import type { ShippingQuote } from "@ccraices/shared/shipping";
import { BadRequestException, ConflictException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { z } from "zod";
import { CatalogDatabase } from "../catalog/catalog.database";
import { CatalogService } from "../catalog/catalog.service";

const cartSchema = z.strictObject({
  lines: z.array(z.strictObject({
    storeId: z.string().min(1).max(64), sku: z.string().min(1).max(64),
    variant: z.string().min(1).max(80), count: z.int().positive().max(2_147_483_647),
  })).max(100),
});

export async function removeConfirmedLines(
  tx: Pick<NonNullable<CatalogDatabase["client"]>, "$queryRaw" | "savedCustomerCart">,
  customerId: string,
  quote: ShippingQuote,
) {
  const [saved] = await tx.$queryRaw<{ lines: unknown }[]>`
    SELECT lines FROM public.saved_customer_carts WHERE customer_id = ${customerId}::uuid FOR UPDATE
  `;
  if (!saved) return;
  const parsed = cartSchema.safeParse(saved);
  if (!parsed.success) return;

  const purchased = new Map<string, number>();
  for (const line of quote.lines) {
    const key = JSON.stringify([line.sku, line.variant]);
    purchased.set(key, (purchased.get(key) ?? 0) + line.count);
  }
  let changed = false;
  const lines = parsed.data.lines.flatMap(line => {
    const count = line.storeId === quote.storeId ? purchased.get(JSON.stringify([line.sku, line.variant])) : undefined;
    if (!count) return [line];
    changed = true;
    return line.count > count ? [{ ...line, count: line.count - count }] : [];
  });
  if (changed) await tx.savedCustomerCart.update({ where: { customerId }, data: { lines } });
}

@Injectable()
export class CustomerCartService {
  constructor(private readonly database: CatalogDatabase, private readonly catalog: CatalogService) {}

  private get client() {
    if (!this.database.client) throw new ServiceUnavailableException("El carrito guardado no está disponible.");
    return this.database.client;
  }

  async read(customerId: string): Promise<CustomerCart> {
    const cart = await this.client.savedCustomerCart.findUnique({ where: { customerId } });
    const parsed = cartSchema.safeParse({ lines: cart?.lines ?? [] });
    if (!parsed.success) throw new ServiceUnavailableException("El carrito guardado no está disponible.");
    return { lines: parsed.data.lines, updatedAt: cart?.updatedAt.toISOString() ?? null };
  }

  async save(customerId: string, data: unknown): Promise<CustomerCart> {
    const parsed = cartSchema.safeParse(data);
    if (!parsed.success) throw new BadRequestException("Revisa los productos del carrito.");
    const { lines } = parsed.data;
    const { products } = await this.catalog.read();
    const quantities = new Map<string, number>();
    const variants = new Set<string>();
    const bySku = new Map(products.map(item => [item.sku, item]));
    for (const line of lines) {
      const item = bySku.get(line.sku);
      const options = item?.variants.length ? item.variants : ["Estándar"];
      if (!item || item.storeId !== line.storeId || !options.includes(line.variant)
        || line.variant === "Personalizado" || line.variant === "A medida") {
        throw new ConflictException("Algún producto ya no está disponible con esa variante.");
      }
      const key = JSON.stringify([line.sku, line.variant]);
      if (variants.has(key)) throw new BadRequestException("El carrito contiene productos duplicados.");
      variants.add(key);
      const quantity = (quantities.get(line.sku) ?? 0) + line.count;
      if (quantity > item.stock) throw new ConflictException("Revisa la cantidad disponible de " + item.name + ".");
      quantities.set(line.sku, quantity);
    }
    const cart = await this.client.savedCustomerCart.upsert({
      where: { customerId },
      create: { customerId, lines },
      update: { lines },
      select: { updatedAt: true },
    });
    return { lines, updatedAt: cart.updatedAt.toISOString() };
  }
}

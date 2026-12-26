import { randomUUID } from "node:crypto";
import type { PublicCatalog } from "@ccraices/shared/catalog";
import type { QuoteRequest, ShippingQuote } from "@ccraices/shared/shipping";
import { BadRequestException, ConflictException } from "@nestjs/common";
import { z } from "zod";

const place = z.string().trim().min(2).max(80).regex(/^[\p{L}][\p{L}\p{M} .'’-]+$/u);
const amount = z.int().positive().max(999_999_999_999);
const measure = z.number().positive().max(10_000);
const weight = z.string().regex(/^\d{1,7}(\.\d{1,3})?$/);
const line = z.strictObject({
  sku: z.string().min(1).max(64),
  variant: z.string().min(1).max(160),
  count: z.int().positive().max(2_147_483_647),
  price: z.number().positive(),
  weight,
  packedWeight: weight,
});

const requestSchema = z.strictObject({
  storeId: z.string().min(1).max(64),
  lines: z.array(line).min(1).max(100),
  department: place,
  municipality: place,
  carrier: z.enum(["Servientrega", "Inter Rapidísimo", "Coordinadora"]),
  parcels: z.int().positive().max(9999).optional(),
  dimensionsCm: z.strictObject({ length: measure, width: measure, height: measure }).optional(),
  declaredCop: amount.optional(),
  freightCop: amount,
  reference: z.string().trim().min(1).max(80).regex(/^[\p{L}\d ._/#-]+$/u).optional(),
});

export function parseRequest(body: unknown): QuoteRequest {
  const result = requestSchema.safeParse(body);
  if (!result.success) {
    throw new BadRequestException("Revisa el destino, los datos del paquete y el valor del envío en pesos enteros.");
  }
  return result.data;
}

export function calculateQuote(request: QuoteRequest, catalog: PublicCatalog): ShippingQuote {
  const products = new Map(catalog.products.map((item) => [item.sku, item]));
  const quantities = new Map<string, number>();
  let cents = 0;
  let netGrams = 0;
  let packedGrams = 0;
  for (const line of request.lines) {
    const item = products.get(line.sku);
    if (!item || item.storeId !== request.storeId) {
      throw new BadRequestException("Todos los productos deben pertenecer a la tienda seleccionada.");
    }
    const variants = item.variants.length ? item.variants : ["Estándar"];
    if (!variants.includes(line.variant) || ["Personalizado", "A medida"].includes(line.variant)) {
      throw new BadRequestException("Revisa la variante. Las piezas personalizadas requieren una propuesta de la tienda.");
    }
    const count = (quantities.get(item.sku) ?? 0) + line.count;
    if (count > item.stock) {
      throw new ConflictException("La cantidad supera las existencias de " + item.name + ". Revisa el carrito.");
    }
    quantities.set(item.sku, count);
    if (item.price !== line.price || item.weight !== line.weight || item.packedWeight !== line.packedWeight
      || Number(item.weight) <= 0 || Number(item.packedWeight) < Number(item.weight)) {
      throw new ConflictException("Revisa el precio y los pesos. Actualiza el catálogo y vuelve a cotizar.");
    }
    cents += Math.round(item.price * 100) * line.count;
    netGrams += Math.round(Number(item.weight) * 1000) * line.count;
    packedGrams += Math.round(Number(item.packedWeight) * 1000) * line.count;
  }
  if (cents >= 1e14 || !Number.isSafeInteger(packedGrams)) {
    throw new BadRequestException("El pedido supera los límites de la cotización.");
  }
  return {
    ...request, id: randomUUID(), source: "manual-demo", currency: "COP",
    origin: "Cartago, Valle del Cauca", netGrams, packedGrams,
    subtotalCop: cents / 100,
    totalCop: (cents + request.freightCop * 100) / 100,
  };
}

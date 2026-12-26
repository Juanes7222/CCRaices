import type { ProductSummary, StoreSummary } from "@ccraices/shared/catalog";
import type { CustomerCartLine } from "@ccraices/shared/customers";

export type Shop = StoreSummary;
export type Product = ProductSummary & { shop: Shop };
export type CartLine = CustomerCartLine;

export function storeGroup(shop: Shop, lines: CartLine[], products: Product[]) {
  return lines.flatMap((line) => {
    if (line.storeId !== shop.id) return [];
    const item = products.find((product) => product.sku === line.sku && product.storeId === shop.id);
    return item ? [{ line, item }] : [];
  });
}

export function needsProposal(variant: string) {
  return variant === "Personalizado" || variant === "A medida";
}

export const money = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
}).format;

export function stockLeft(item: Product, lines: CartLine[]) {
  return item.stock - lines.reduce((sum, line) => sum + (line.sku === item.sku ? line.count : 0), 0);
}

export function restoreCart(source: CartLine[], products: Product[]): CartLine[] {
  const valid: CartLine[] = [];
  const bySku = new Map(products.map(item => [item.sku, item]));
  for (const line of source) {
    const item = bySku.get(line?.sku);
    if (!item || !item.variants.includes(line.variant) || needsProposal(line.variant)
      || !Number.isInteger(line.count) || line.count <= 0) continue;
    const count = Math.min(line.count, stockLeft(item, valid));
    if (count <= 0) continue;
    const existing = valid.find(entry => entry.sku === line.sku && entry.variant === line.variant);
    if (existing) existing.count += count;
    else valid.push({ storeId: item.storeId, sku: item.sku, variant: line.variant, count });
  }
  return valid;
}

import type { ProductSummary, StoreSummary } from "@ccraices/shared/catalog";

export type Shop = StoreSummary;
export type Product = ProductSummary & { shop: Shop };
export type CartLine = { sku: string; variant: string; count: number };

export const money = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
}).format;

export function stockLeft(item: Product, lines: CartLine[]) {
  return item.stock - lines.reduce((sum, line) => sum + (line.sku === item.sku ? line.count : 0), 0);
}
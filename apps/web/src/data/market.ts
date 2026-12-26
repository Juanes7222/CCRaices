import type { ProductSummary, StoreSummary } from "@ccraices/shared/catalog";

export type Shop = StoreSummary;
export type Product = ProductSummary & { shop: Shop };
export type CartLine = { storeId: string; sku: string; variant: string; count: number };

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

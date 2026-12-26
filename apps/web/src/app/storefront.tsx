import type { PublicCatalog } from "@ccraices/shared/catalog";
import type { Product, Shop } from "../data/market";
import { cache } from "react";
import { notFound } from "next/navigation";
import { Marketplace } from "./marketplace";

export type Destination = { kind: "home" | "catalog" | "directory" } | { kind: "shop"; slug: string } | { kind: "product"; sku: string };

function localImage(key: string | null) {
  return key && /^imagenes\/(?:fachadas|productos)\/[a-z0-9-]+\.webp$/.test(key) ? "/" + key : null;
}

export const loadCatalog = cache(async function loadCatalog() {
  const origin = process.env.CATALOG_API_URL ?? "http://127.0.0.1:3001";
  try {
    const response = await fetch(new URL("/catalog", origin), {
      cache: "no-store",
      signal: AbortSignal.timeout(4_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data: PublicCatalog = await response.json();
    const stores: Shop[] = data.stores.map((store) => ({ ...store, image: localImage(store.image) }));
    const bySlug = new Map(stores.map((store) => [store.id, store]));
    const products: Product[] = data.products.flatMap((item) => {
      const shop = bySlug.get(item.storeId);
      if (!shop) return [];
      return [{
        ...item,
        shop,
        image: localImage(item.image),
        variants: item.variants.length ? item.variants : ["Estándar"],
      }];
    });
    return { stores, products, available: true };
  } catch (error) {
    console.error("Error al cargar el catálogo desde la API.", error instanceof Error ? error.message : "");
    return { stores: [], products: [], available: false };
  }
});

export async function Storefront({ destination }: { destination: Destination }) {
  const catalog = await loadCatalog();
  const shop = destination.kind === "shop" ? catalog.stores.find(s => s.id === destination.slug) : undefined;
  const item = destination.kind === "product" ? catalog.products.find(p => p.sku === destination.sku) : undefined;
  if (catalog.available && ((destination.kind === "shop" && !shop) || (destination.kind === "product" && !item))) notFound();
  return <Marketplace {...catalog} page={destination.kind} shop={shop} item={item} />;
}

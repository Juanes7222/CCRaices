import type { PublicCatalog } from "@ccraices/shared/catalog";
import type { Product, Shop } from "../data/market";
import { cache, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { Marketplace } from "./marketplace";
import { readCustomer } from "./account-api";
import { storeImage } from "./store-photo";

export type Destination = { kind: "home" | "catalog" | "directory" | "account" | "orders" | "support" }
  | { kind: "shop"; slug: string } | { kind: "product"; sku: string } | { kind: "order"; id: string };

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
    const stores: Shop[] = data.stores.map((store) => ({ ...store, image: storeImage(store.image) }));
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

export async function Storefront({ destination, children }: { destination: Destination; children?: ReactNode }) {
  const [catalog, customer] = await Promise.all([loadCatalog(), readCustomer()]);
  const shop = destination.kind === "shop" ? catalog.stores.find(s => s.id === destination.slug) : undefined;
  const item = destination.kind === "product" ? catalog.products.find(p => p.sku === destination.sku) : undefined;
  if (catalog.available && ((destination.kind === "shop" && !shop) || (destination.kind === "product" && !item))) notFound();
  return <Marketplace {...catalog} page={destination.kind} shop={shop} item={item}
    orderId={destination.kind === "order" ? destination.id : undefined}
    customer={"data" in customer ? customer.data : undefined}>{children}</Marketplace>;
}

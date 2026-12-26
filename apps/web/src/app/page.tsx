import type { PublicCatalog } from "@ccraices/shared/catalog";
import type { Product, Shop } from "../data/market";
import { Marketplace } from "./marketplace";

export const dynamic = "force-dynamic";

function localImage(key: string | null) {
  return key && /^imagenes\/(?:fachadas|productos)\/[a-z0-9-]+\.webp$/.test(key) ? "/" + key : null;
}

async function loadCatalog() {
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
}

export default async function HomePage() {
  const catalog = await loadCatalog();
  return <Marketplace {...catalog} />;
}

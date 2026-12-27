import { Plus } from "lucide-react";
import { StoreLink as Link } from "../../store-link";
import { loadCatalog } from "../../storefront";
import { readStore } from "./catalog-data";
import { CatalogWorkspace, catalogPath } from "./catalog-ui";
import { ProductList } from "./product-list";
import styles from "./catalog.module.css";

export const metadata = { title: "Productos de mi tienda | Raíces" };

export default async function SupplierStore({ searchParams }: {
  searchParams: Promise<{ buscar?: string; stock?: string; retirado?: string }>;
}) {
  const access = await readStore();
  const [{ products, available }, params] = await Promise.all([loadCatalog(), searchParams]);
  const items = products.filter(item => item.storeId === access.data?.storeSlug).map(({ sku, name, category, stock, image, price }) => ({ sku, name, category, stock, image, price }));
  const search = typeof params.buscar === "string" ? params.buscar.slice(0, 100) : "";
  const stock = params.stock === "agotado" || params.stock === "menor" ? params.stock : "";
  return <CatalogWorkspace current="store">
    <header className={styles.toolbar}>
      <h1>Productos</h1>
      {(access.data?.requests || access.data?.createProduct) && <Link href={catalogPath + "/gestionar"} className="btn primary"><Plus aria-hidden />Añadir producto</Link>}
    </header>
    {params.retirado === "1" && <p className={styles.saved} role="status">Producto retirado del catálogo.</p>}
    {access.error || !available ? <p role="alert">{access.error || "No se pudo cargar el catálogo."}</p>
      : <ProductList key={search + ":" + stock} products={items} initialSearch={search} initialStock={stock} />}
  </CatalogWorkspace>;
}

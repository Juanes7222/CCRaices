import Image from "next/image";
import { productThumbnail } from "../media/product-thumbnail";
import type { SupplierOrderCounts } from "@ccraices/shared/orders";
import type { SupplierCatalogRequests } from "@ccraices/shared/supplier-catalog";
import { ArrowRight, Box, ChevronRight, Package, PackageCheck, Plus, Truck } from "lucide-react";
import { accountRequest } from "../account-api";
import { StoreLink as Link } from "../store-link";
import { loadCatalog } from "../storefront";
import { money } from "../../data/market";
import { catalogRequest, readStore } from "./tienda/catalog-data";
import { CatalogWorkspace, catalogPath, productPath, requestsPath } from "./tienda/catalog-ui";
import { catalogDate, kinds, statusLabel } from "./tienda/request-fields";
import { queryString } from "./pedidos/filters";
import styles from "./portal.module.css";

export const metadata = { title: "Inicio de proveedores | Raíces" };

const stages = [
  ["awaiting_preparation", "Por preparar", Box],
  ["preparing", "En preparación", PackageCheck],
  ["ready", "Para despachar", Truck],
] as const;

export default async function SupplierHome() {
  const access = await readStore();
  if ("error" in access) return <CatalogWorkspace current="home"><p role="alert">{access.error}</p></CatalogWorkspace>;
  const canRequest = access.data.requests || access.data.createProduct;
  const [catalog, orders, drafts, recent] = await Promise.all([
    loadCatalog(), access.data.orders ? accountRequest<SupplierOrderCounts>("/supplier/orders/summary") : null,
    canRequest ? catalogRequest<SupplierCatalogRequests>("/requests?status=draft") : null,
    canRequest ? catalogRequest<SupplierCatalogRequests>("/requests") : null,
  ]);
  const { storeSlug, storeName } = access.data;
  const shop = catalog.stores.find(s => s.id === storeSlug);
  const products = catalog.products.filter(p => p.storeId === storeSlug).sort((a,b) => a.stock - b.stock);
  const draft = drafts?.data?.requests[0];
  const counts = orders && "data" in orders ? orders.data : undefined;
  const next = stages.find(([stage]) => counts?.[stage]);
  const focus = next ? ["/proveedores/pedidos" + queryString(next[0]), "Gestionar pedidos"]
    : draft ? [requestsPath + "/" + draft.id + "?editar=1", "Continuar borrador"]
    : products[0]?.stock === 0 ? [catalogPath + "?stock=agotado", "Revisar agotados"]
    : products.length || !catalog.available || !canRequest ? [catalogPath, "Ver productos"] : [catalogPath + "/gestionar", "Añadir producto"];
  return <CatalogWorkspace current="home">
    <header className={styles.cover}>
      <h1>{storeName}</h1>
      {shop && <p>Local {shop.unit} · {shop.category}</p>}
      <div>
        <Link className="btn" href={focus[0]}>{focus[1]} <ArrowRight aria-hidden /></Link>
      </div>
    </header>
    {orders && <section className={styles.block} data-dashboard-section>
      <header><h2>Pedidos pendientes</h2><Link href="/proveedores/pedidos">Ver todos <ArrowRight aria-hidden /></Link></header>
      {"data" in orders ? <div className={styles.stages}>
        {stages.map(([key, label, Icon]) => <Link key={key} data-pending={orders.data[key] > 0} href={"/proveedores/pedidos" + queryString(key)}>
          <Icon aria-hidden /><span>{label}</span><strong>{orders.data[key]}</strong><ChevronRight aria-hidden />
        </Link>)}
      </div> : <p role="alert">{orders.error}</p>}
    </section>}
    <div className={recent ? styles.columns : undefined}>
      <section className={styles.block} data-dashboard-section>
        <header><h2>Inventario</h2><Link href={catalogPath + "?stock=menor"}>Ver todo <ArrowRight aria-hidden /></Link></header>
        {!catalog.available ? <p role="alert">No se pudo cargar el inventario.</p> :
          !products.length ? <p>Aún no hay productos publicados en tu tienda.</p> :
          products.slice(0, 4).map(product => <Link key={product.sku} href={productPath(product.sku)} className={styles.line}>
            {product.image ? <Image width={50} height={50} alt="" unoptimized src={productThumbnail(product.image)} /> : <Package aria-hidden />}
            <div>{product.name}<small>{money(product.price)}</small></div>
            <span className={styles.stock} data-empty={product.stock === 0}>{product.stock ? product.stock + (product.stock === 1 ? " ud." : " uds.") : "Agotado"}</span>
          </Link>)}
        {canRequest && <Link className={styles.shortcut} href={catalogPath + "/gestionar"}><Plus aria-hidden />Añadir producto</Link>}
      </section>
      {recent && <section className={styles.block} data-dashboard-section>
        <header><h2>Solicitudes recientes</h2><Link href={requestsPath}>Ver todas <ArrowRight aria-hidden /></Link></header>
        {"error" in recent && <p role="alert">{recent.error}</p>}
        {recent.data?.requests.slice(0, 4).map(item =>
          <Link key={item.id} className={styles.line} href={requestsPath + "/" + item.id + (item.status === "draft" ? "?editar=1" : "")}>
            <div>{item.subject}<small>{kinds[item.kind]} · <time dateTime={item.updatedAt}>{catalogDate.format(new Date(item.updatedAt))}</time></small></div>
            <span className={styles.requestStatus} data-request={item.status}>{item.status === "draft" ? "Continuar borrador" : statusLabel[item.status]}</span>
            <ChevronRight aria-hidden />
          </Link>)}
        {recent.data?.requests.length === 0 && <p>Aquí verás tus borradores y los cambios que envíes a revisión.</p>}
      </section>}
    </div>
  </CatalogWorkspace>;
}

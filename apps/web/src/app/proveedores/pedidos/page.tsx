import type { SupplierOrders } from "@ccraices/shared/orders";
import { redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, ChevronRight } from "lucide-react";
import { Parcel } from "../../atencion-al-cliente/parcel";
import { money } from "../../../data/market";
import { accountRequest } from "../../account-api";
import { FulfillmentBadge } from "../../order-tracking";
import { FilteredResults } from "../../view-motion";
import { StoreLink as Link } from "../../store-link";
import { filters, orderDate, orderQuery, queryString } from "./filters";
import { MobileFilter } from "../mobile-filter";
import { CatalogWorkspace } from "../tienda/catalog-ui";
import styles from "../supplier.module.css";

export const metadata = { title: "Pedidos de tienda | Raíces" };
const route = "/proveedores/pedidos";

export default async function SupplierOrdersPage({ searchParams }: { searchParams: Promise<{ pagina?: string; estado?: string }> }) {
  const { page, status } = orderQuery(await searchParams);
  const result = await accountRequest<SupplierOrders>("/supplier/orders?page=" + page + (status ? "&status=" + status : ""));
  if ("error" in result) {
    if (result.status === 401) redirect("/proveedores/registro?modo=ingreso");
    if (result.status === 403) redirect("/proveedores/registro");
    return <CatalogWorkspace current="orders">
      <h1>Pedidos de tienda</h1>
      <p role="alert" className={styles.error}>{result.error}</p>
      <a href={route} className="text-link">Volver a intentar</a>
    </CatalogWorkspace>;
  }
  const { orders, hasMore } = result.data;
  return <CatalogWorkspace current="orders">
    <div className={styles.listHeading}><h1>Pedidos</h1>
      <MobileFilter status={status} label="Filtrar pedidos" options={filters} route={route} />
    </div>
    <nav className={styles.filters} aria-label="Filtrar pedidos">{filters.map(([key, label]) =>
      <Link key={key} href={route + queryString(key)} scroll={false} filter prefetch={false}
        aria-current={key === status ? "page" : undefined}>{label}</Link>)}</nav>
    <FilteredResults selection={status + ":" + page}>
      {orders.length ? <div className={styles.orders}>
        <div aria-hidden="true"><span>Pedido</span><span>Fecha y hora</span><span>Estado</span><span>Productos (COP)</span></div>
        <ul>{orders.map(order => <li key={order.id}>
          <Link href={route + "/" + order.id + queryString(status, page)} prefetch={false}>
            <strong><span className="sr-only">Pedido </span>#{order.id.slice(0, 8).toUpperCase()}</strong>
            <time dateTime={order.createdAt}>{orderDate.format(new Date(order.createdAt))}</time>
            <FulfillmentBadge status={order.fulfillmentStatus} />
            <span><span className="sr-only">Productos en COP </span>{money(order.subtotalCop)}</span>
            <ChevronRight aria-hidden />
          </Link>
        </li>)}</ul>
      </div> : <div className={styles.empty}>
        <Parcel />
        <h3>{page > 1 ? "No hay más pedidos" : status ? "Sin pedidos en este estado" : "Aún no hay pedidos"}</h3>
        {status || page > 1 ? <Link className="text-link" href={route} filter scroll={false}>Ver todos los pedidos</Link>
          : <p>Cuando se apruebe el primer pago, el pedido aparecerá aquí.</p>}
      </div>}
      {(page > 1 || hasMore) && <nav className={styles.pagination} aria-label="Páginas de pedidos">
        {page > 1 && <Link href={route + queryString(status, page - 1)} filter scroll={false} className="text-link"><ArrowLeft aria-hidden /> Anterior</Link>}
        <span>Página {page}</span>
        {hasMore && <Link href={route + queryString(status, page + 1)} filter scroll={false} className="text-link">Siguiente <ArrowRight aria-hidden /></Link>}
      </nav>}
    </FilteredResults>
  </CatalogWorkspace>;
}

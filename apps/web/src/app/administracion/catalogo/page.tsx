import type { CatalogAdminQueue, CatalogQueueStatus } from "@ccraices/shared/supplier-catalog";
import { ArrowRight, ChevronRight, Package } from "lucide-react";
import Image from "next/image";
import { FilteredResults } from "../../view-motion";
import { StoreLink as Link } from "../../store-link";
import { loadCatalog } from "../../storefront";
import { catalogDate, kinds } from "../../proveedores/tienda/request-fields";
import { adminRequest } from "./access";
import { filters, queuePath, query, readFilters, type Search } from "./queue-filters";
import { StoreFilter } from "./store-filter";
import { EmptyTray } from "./empty-tray";
import s from "./panel.module.css";

const empty = {
  submitted: "No hay solicitudes pendientes de revisión.",
  approved: "Aquí verás los cambios listos para publicar.",
  declined: "Aquí verás las solicitudes que se rechazaron.",
  published: "Aquí verás los cambios que llegaron al catálogo.",
};
const shortcuts = { submitted: "Revisar solicitudes", approved: "Ver aprobadas", declined: "Ver rechazadas", published: "Ver publicadas" };

function EmptyQueue({ status, store, page, counts }: {
  status: CatalogQueueStatus; store: string; page: number; counts: CatalogAdminQueue["counts"];
}) {
  const first = (["submitted", "approved", "published", "declined"] as const).find(key => counts[key]);
  const clear = status === "submitted" && page === 1;
  return <section className={s.empty}>
    <EmptyTray clear={clear} />
    <h2>{page > 1 ? "Fin de la lista" : clear ? "Revisión al día" : "Sin solicitudes"}</h2>
    {page === 1 && <p>{empty[status]}</p>}
    {first ? <Link href={queuePath + query(first, store)} filter scroll={false}>{first === status ? "Volver al inicio" : shortcuts[first]} <ArrowRight aria-hidden /></Link>
      : store && <Link href={queuePath + query(status, "")} filter scroll={false}>Ver todas las tiendas <ArrowRight aria-hidden /></Link>}
  </section>;
}

export default async function CatalogInbox({ searchParams }: { searchParams: Promise<Search> }) {
  const { status, page, store } = readFilters(await searchParams);
  const params = new URLSearchParams({ status, page: String(page) });
  if (store) params.set("store", store);
  const [result, catalog] = await Promise.all([adminRequest<CatalogAdminQueue>("/requests?" + params), loadCatalog()]);
  if ("error" in result) return <>
    <h1>Revisión de catálogo</h1>
    <p role="alert" className={s.notice}>{result.error}</p>
    {store && <Link href={queuePath} className="text-link">Volver a la bandeja</Link>}
  </>;
  const { requests, counts, stores, hasMore } = result.data;
  const url = (next: CatalogQueueStatus, number = 1) => queuePath + query(next, store, number);
  const photos = new Map(catalog.products.map(item => [item.sku, item.image]));
  return <>
    <header className={s.toolbar}>
      <h1>Revisión de catálogo</h1>
      {stores.length > 1 && <StoreFilter options={stores} store={store} status={status} />}
    </header>
    <nav className={s.filters} aria-label="Estado de las solicitudes">
      {filters.map(([key, label]) => <Link href={url(key)} key={key} scroll={false} filter aria-current={status === key ? "page" : undefined}>
        {label} <span>{counts[key]}</span>
      </Link>)}
    </nav>
    <FilteredResults selection={status + ":" + store + ":" + page}>
      {requests.length ? <div className={s.queue}>
        <div className={s.columns} aria-hidden><span>Producto</span><span>Tienda</span><span>Actualización</span></div>
        <ul>
          {requests.map(request => {
            const image = request.photoId ? "/media/revision/" + request.photoId : request.sku && photos.get(request.sku);
            return <li key={request.id}>
              <Link href={queuePath + "/" + request.id + query(status, store, page)}>
                <div className={s.item}>
                  {image ? <Image src={image} alt="" unoptimized width={52} height={52} /> : <span><Package aria-hidden /></span>}
                  <div><strong>{request.subject}</strong><small>{kinds[request.kind]}</small></div>
                </div>
                <span>{request.storeName}</span>
                <time dateTime={request.updatedAt}>{catalogDate.format(new Date(request.updatedAt))}</time>
                <ChevronRight aria-hidden />
              </Link>
            </li>;
          })}
        </ul>
      </div> : <EmptyQueue status={status} page={page} store={store} counts={counts} />}
      {(page > 1 || hasMore) && <nav className={s.pager} aria-label="Páginas de solicitudes">
        {page > 1 && <Link className="text-link" href={url(status, page - 1)} filter scroll={false}>Anterior</Link>}
        <span>Página {page}</span>
        {hasMore && <Link className="text-link" href={url(status, page + 1)} filter scroll={false}>Siguiente</Link>}
      </nav>}
    </FilteredResults>
  </>;
}

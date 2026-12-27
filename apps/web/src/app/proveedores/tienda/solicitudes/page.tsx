import type { SupplierCatalogRequests } from "@ccraices/shared/supplier-catalog";
import { ArrowRight, Files, Plus } from "lucide-react";
import { FilteredResults } from "../../../view-motion";
import { StoreLink as Link } from "../../../store-link";
import { CatalogWorkspace, requestsPath } from "../catalog-ui";
import { requestFilter, requestFilters } from "./filters";
import { MobileFilter } from "../../mobile-filter";
import { catalogRequest } from "../catalog-data";
import { catalogDate, kinds, statusLabel } from "../request-fields";
import styles from "../catalog.module.css";

export const metadata = { title: "Solicitudes de catálogo | Raíces" };

export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ pagina?: string; estado?: string }> }) {
  const { page, status, query } = requestFilter(await searchParams);
  const result = await catalogRequest<SupplierCatalogRequests>("/requests?page=" + page + (status ? "&status=" + status : ""));
  const draftQuery = new URLSearchParams(query);
  draftQuery.set("editar", "1");
  const listPath = requestsPath + "?" + (status ? "estado=" + status + "&" : "") + "pagina=";
  return <CatalogWorkspace current="requests">
    <header className={styles.toolbar}>
      <h1>Solicitudes</h1>
      <Link className="btn primary" href={requestsPath + "/nueva"}><Plus aria-hidden /> Añadir producto</Link>
    </header>
    <MobileFilter status={status} options={requestFilters} label="Filtrar solicitudes" route={requestsPath} />
    <nav aria-label="Estado de solicitudes" className={styles.filters}>
      {requestFilters.map(([key, title]) => <Link key={key} href={requestsPath + (key ? "?estado=" + key : "")}
        aria-current={status === key ? "page" : undefined} scroll={false} filter>{title}</Link>)}
    </nav>
    <FilteredResults selection={status + ":" + page}>
      {"error" in result ? <p role="alert">{result.error}</p> : <>
        {result.data.requests.length ? <ul className={styles.requestList}>
          {result.data.requests.map(request => <li key={request.id}>
            <Link href={requestsPath + "/" + request.id + (request.status === "draft" ? "?" + draftQuery : query.size ? "?" + query : "")}>
              <div><strong>{request.subject}</strong><small>{kinds[request.kind]}</small></div>
              <time dateTime={request.updatedAt}>{catalogDate.format(new Date(request.updatedAt))}</time>
              <span className={styles.badge} data-state={request.status}>{statusLabel[request.status]}</span>
              <ArrowRight aria-hidden />
            </Link>
          </li>)}
        </ul> : <div className={styles.empty}><Files aria-hidden />
          <h2>{status ? "Sin solicitudes en este estado" : page > 1 ? "No hay más solicitudes" : "Aún no tienes solicitudes"}</h2>
          {status ? <Link className="text-link" href={requestsPath} filter scroll={false}>Ver todas las solicitudes</Link>
            : <Link className="text-link" href="/proveedores/tienda">Gestionar productos</Link>}
        </div>}
        {(page > 1 || result.data.hasMore) && <nav className={styles.pager} aria-label="Páginas de solicitudes">
          {page > 1 && <Link href={listPath + (page - 1)} filter scroll={false} className="text-link">Anterior</Link>}
          <span>Página {page}</span>
          {result.data.hasMore && <Link href={listPath + (page + 1)} filter scroll={false} className="text-link">Siguiente</Link>}
        </nav>}
      </>}
    </FilteredResults>
  </CatalogWorkspace>;
}

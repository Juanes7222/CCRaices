import type { SupplierApplicationInbox, SupplierApplicationStatus } from "@ccraices/shared/suppliers";
import { ChevronRight, Store } from "lucide-react";
import { StoreLink as Link } from "../../store-link";
import { FilteredResults } from "../../view-motion";
import { catalogDate } from "../../proveedores/tienda/request-fields";
import { adminRequest } from "../catalogo/access";
import { EmptyTray } from "../catalogo/empty-tray";
import s from "../catalogo/panel.module.css";
import { applicationQuery, applicationsPath, readFilters, statusLabels, type ApplicationSearch } from "./filters";

const statuses: SupplierApplicationStatus[] = ["pending", "approved", "declined"];

function url(status: SupplierApplicationStatus, page = 1, id?: string) {
  const query = applicationQuery(status, page);
  return applicationsPath + (id ? "/" + encodeURIComponent(id) : "") + (query.size ? "?" + query : "");
}

export default async function ApplicationsInbox({ searchParams }: { searchParams: Promise<ApplicationSearch> }) {
  const { status, page } = readFilters(await searchParams);
  const result = await adminRequest<SupplierApplicationInbox>("/applications?" + new URLSearchParams({ status, page: String(page) }));
  return <>
    <header className={s.toolbar}><h1>Postulaciones de proveedores</h1></header>
    {"error" in result ? <p role="alert" className={s.notice}>{result.error}</p> : <>
      <nav className={s.filters} aria-label="Estado de la postulación">
        {statuses.map(key => <Link key={key} href={url(key)} scroll={false} filter aria-current={key === status ? "page" : undefined}>
          {statusLabels[key]} <span>{result.data.counts[key]}</span>
        </Link>)}
      </nav>
      <FilteredResults selection={status + ":" + page}>
        {result.data.applications.length ? <div className={s.queue}>
          <div className={s.columns} aria-hidden="true"><span>Negocio</span><span>Postulante</span><span>Radicación</span></div>
          <ul>{result.data.applications.map(item => <li key={item.id}>
            <Link href={url(status, page, item.id)} prefetch={false}>
              <div className={s.item}><span><Store aria-hidden /></span><div><strong>{item.businessName}</strong></div></div>
              <span>{item.applicantName}</span>
              <time dateTime={item.submittedAt}>{catalogDate.format(new Date(item.submittedAt))}</time>
              <ChevronRight aria-hidden />
            </Link>
          </li>)}</ul>
        </div> : <section className={s.empty}>
          <EmptyTray clear={status === "pending" && page === 1} />
          <h2>{page > 1 ? "Fin de la lista" : "No hay postulaciones " + statusLabels[status].toLowerCase()}</h2>
        </section>}
        {(page > 1 || result.data.hasMore) && <nav className={s.pager} aria-label="Páginas de postulaciones">
          {page > 1 && <Link className="text-link" href={url(status, page - 1)} filter scroll={false}>Anterior</Link>}
          <span>Página {page}</span>
          {result.data.hasMore && <Link className="text-link" href={url(status, page + 1)} filter scroll={false}>Siguiente</Link>}
        </nav>}
      </FilteredResults>
    </>}
  </>;
}

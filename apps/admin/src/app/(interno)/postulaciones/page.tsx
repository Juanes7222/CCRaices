import type { SupplierApplicationInbox } from "@ccraices/shared/suppliers";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, FileClock, Search, X } from "lucide-react";
import { panelRequest } from "../../api";
import { Monogram } from "../../brand";
import { applicationUrl, applicationsPath, date, readFilters, statusLabels, statusList, type ApplicationSearch } from "./filters";
import { SortOrder } from "./order";

export const metadata = { title: "Postulaciones" };
const emptyText = {
  pending: ["Todo al día", "Cuando un negocio se postule, podrás revisar su expediente aquí."],
  approved: ["Sin aprobaciones todavía", "Aquí verás los negocios que pasaron la revisión preliminar."],
  declined: ["No hay postulaciones rechazadas", "Aquí podrás consultar los motivos de cada rechazo."],
  all: ["Aún no hay postulaciones", "Aquí aparecerán los negocios que soliciten unirse a Raíces."],
  documents: ["Documentos al día", "Aquí aparecerán los expedientes con archivos nuevos o corregidos."],
};
const outcomes = { pending: "Pendiente", approved: "Aprobada", declined: "Rechazada" };
type Filters = ReturnType<typeof readFilters>;

function EmptyView({ filters }: { filters: Filters }) {
  const { status, page, q } = filters;
  const [title, hint] = page > 1 ? ["Fin de la lista", ""] : q
    ? ["Sin resultados", "Prueba con otro nombre de negocio o postulante."] : emptyText[status];
  return <div className="empty">
    <div className="shop" aria-hidden />
    <h2>{title}</h2>
    {hint && <p>{hint}</p>}
    {(page > 1 || q) && <Link className="return" href={applicationUrl({ ...filters, q: page > 1 ? q : "", page: 1 })}>
      {page > 1 ? "Volver al inicio" : "Limpiar búsqueda"}<ArrowRight />
    </Link>}
  </div>;
}

function Queue({ inbox, filters }: { inbox: SupplierApplicationInbox; filters: Filters }) {
  const { status, page } = filters;
  const documents = status === "documents";
  return <section className="sheet queue" aria-label={documents ? "Expedientes con documentos pendientes" : "Bandeja de postulaciones"}>
    <div className="toolbar">
      {documents ? <h2>Por revisar <span className="count">{inbox.counts.documents}</span></h2> :
        <nav className="filters" aria-label="Estado de la postulación">
          {statusList.map(key => <Link key={key} href={applicationUrl({ ...filters, status: key, page: 1 })} aria-current={key === status ? "page" : undefined}>
            {statusLabels[key]} <span className="count">{inbox.counts[key]}</span>
          </Link>)}
        </nav>}
      <SortOrder filters={filters} />
    </div>
    <div key={JSON.stringify(filters)} className="results">
      {inbox.applications.length ? <>
        <div className="queue-columns" aria-hidden><span>Negocio</span><span>Postulante</span><span>Radicación</span><span>{documents ? "Documentos" : "Estado"}</span></div>
        <ul>{inbox.applications.map(item => <li key={item.id}>
          <Link className="row" href={applicationUrl(filters, item.id)} prefetch={false}>
            <span className="business"><Monogram name={item.businessName} /><strong>{item.businessName}</strong></span>
            <span>{item.applicantName}</span>
            <time dateTime={item.submittedAt}>{date.format(new Date(item.submittedAt))}</time>
            <span className="row-state">
              {!documents && <span className="status" data-state={item.status}>{outcomes[item.status]}</span>}
              {!!item.documentsPending && <small><FileClock />{item.documentsPending} por revisar</small>}
            </span>
            <ChevronRight />
          </Link>
        </li>)}</ul>
      </> : <EmptyView filters={filters} />}
    </div>
    {(page > 1 || inbox.hasMore) && <nav className="pagination" aria-label="Páginas de postulaciones">
      {page > 1 && <Link href={applicationUrl({ ...filters, page: page - 1 })}><ChevronLeft />Anterior</Link>}
      <span>Página {page}</span>
      {inbox.hasMore && <Link href={applicationUrl({ ...filters, page: page + 1 })}>Siguiente<ChevronRight /></Link>}
    </nav>}
  </section>;
}

export default async function ApplicationsInbox({ searchParams }: { searchParams: Promise<ApplicationSearch> }) {
  const filters = readFilters(await searchParams);
  const { status, page, q, order } = filters;
  const query = new URLSearchParams({ status, page: String(page), q, order });
  const result = await panelRequest<SupplierApplicationInbox>("/applications?" + query);
  return <>
    <header className="page-heading">
      <h1>{status === "documents" ? "Documentos" : "Postulaciones"}</h1>
      <form className="search" key={q} action={applicationsPath} role="search">
        {status !== "pending" && <input type="hidden" name="estado" value={status} />}
        {order !== "default" && <input type="hidden" name="orden" value={order} />}
        <button type="submit" className="icon-button" aria-label="Buscar"><Search /></button>
        <input name="q" aria-label="Buscar por negocio o postulante" placeholder="Buscar negocio o postulante" maxLength={120} defaultValue={q} />
        {q && <Link className="icon-button" aria-label="Limpiar búsqueda" href={applicationUrl({ status, order })}><X /></Link>}
      </form>
    </header>
    {"error" in result ? <p role="alert">{result.error}</p> : <Queue filters={filters} inbox={result.data} />}
  </>;
}

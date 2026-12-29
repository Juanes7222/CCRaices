import type { InternalInbox, InternalInboxEntry } from "@ccraices/shared/internal-inbox";
import kinds from "@ccraices/shared/pqrs-types.json";
import workflow from "@ccraices/shared/pqrs-workflow.json";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { panelRequest } from "../../api";
import { date } from "../postulaciones/filters";
import { casePath, centralPath, centralUrl, deadlineLabels, deadlineTime, detailUrl, readFilters, sourceLabels, statuses, statusLabel } from "./filters";
import s from "./inbox.module.css";

export const metadata = { title: "Central de solicitudes" };

function Row({ entry }: { entry: InternalInboxEntry }) {
  const kind = entry.source === "pqrs" ? kinds[entry.kind as keyof typeof kinds] ?? entry.kind : entry.kind;
  return <li className={s.entry}>
    <Link className={s.row} href={detailUrl(entry)} prefetch={false}>
      <span className={s.case}>
        <strong>{entry.subject}</strong>
        <small className={s.identifier}>{entry.reference}{entry.ticket && ` / ${entry.ticket}`}</small>
        {entry.source !== "pqrs" && entry.context && <small>{entry.context}</small>}
        {entry.responsible && <small>Responsable · {entry.responsible}</small>}
      </span>
      <span className={s.origin}>{sourceLabels[entry.source]}{kind && <small>{kind}</small>}</span>
      <span className={s.state}>
        <span className="status" data-state={entry.status}>{statusLabel(entry)}</span>
        {entry.priority && <small className={s.priority} data-priority={entry.priority}>{workflow.priority[entry.priority]}</small>}
        {entry.pendingReopening && <small className={s.priority}>Reapertura pendiente</small>}
        {entry.escalated && <small className={s.priority}>Escalado</small>}
        {entry.alert && <small className={s.alert} data-alert={entry.alert}>{deadlineLabels[entry.alert]}</small>}
        {entry.dueAt && <small>Plazo · <time dateTime={entry.dueAt}>{deadlineTime.format(new Date(entry.dueAt))}</time></small>}
      </span>
      <time dateTime={entry.createdAt}>{date.format(new Date(entry.createdAt))}</time>
      <ArrowRight aria-hidden />
    </Link>
    {entry.source !== "internal" && <Link className={s.manageLink} href={casePath(entry.source, entry.id)} aria-label={`Gestionar expediente ${entry.reference}`} prefetch={false}>
      Gestionar
    </Link>}
  </li>;
}

export default async function CentralInbox({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filters = readFilters(await searchParams);
  const query = new URLSearchParams({ source: filters.source, status: filters.status, alert: filters.alert, q: filters.q, page: String(filters.page) });
  const result = await panelRequest<InternalInbox>("/inbox?" + query);
  if ("error" in result) return <><h1>Central de solicitudes</h1><p role="alert">{result.error}</p></>;
  const { entries, canReadPqrs, hasMore, sources, canFileInternalRequest } = result.data;
  const page = filters.page;
  const filtered = filters.source || filters.status || filters.alert || filters.q;
  return <>
    <header className="page-heading"><h1>Central de solicitudes</h1>
      {canFileInternalRequest && <Link className="button" href="/central/radicar">Radicar solicitud interna</Link>}
    </header>
    {!canReadPqrs && <p className={s.notice}>Para ver PQRS necesitas el permiso de consulta y una cuenta activa de atención vinculada.</p>}
    <section className="sheet" aria-label="Bandeja unificada">
      <form key={query.toString()} action={centralPath} role="search" aria-label="Buscar expedientes" className={s.filters}>
        <label className={s.search}>Buscar expediente
          <input type="search" name="q" maxLength={120} defaultValue={filters.q} placeholder="Radicado, asunto o responsable" />
        </label>
        <label>Origen
          <select name="origen" defaultValue={filters.source}>
            <option value="">Todos</option>
            {sources.map(source => <option key={source} value={source}>{sourceLabels[source]}</option>)}
          </select>
        </label>
        <label>Estado
          <select name="estado" defaultValue={filters.status}>
            <option value="">Todos</option>
            {sources.map(source => <optgroup key={source} label={sourceLabels[source]}>
              {Object.entries(statuses[source]).map(([state, label]) =>
                <option key={state} value={`${source}:${state}`}>{label}</option>)}
            </optgroup>)}
          </select>
        </label>
        <label>Seguimiento
          <select name="alerta" defaultValue={filters.alert}>
            <option value="">Todos</option>
            <option value="overdue">Vencidos</option>
            <option value="soon">Por vencer</option>
            <option value="escalated">Escalados</option>
          </select>
        </label>
        <button className="button">Filtrar</button>
        {filtered && <Link className="return" href={centralPath}>Limpiar filtros</Link>}
      </form>
      {entries.length ? <>
        <div className={s.columns} aria-hidden><span>Expediente</span><span>Origen</span><span>Estado</span><span>Radicación</span></div>
        <ul className={s.entries}>{entries.map(entry => <Row key={entry.source + ":" + entry.id} entry={entry} />)}</ul>
      </> : <p className={s.empty}>No hay expedientes para esta búsqueda.</p>}
      {(page > 1 || hasMore) && <nav className="pagination" aria-label="Páginas de la central">
        {page > 1 && <Link href={centralUrl(filters, page - 1)}><ChevronLeft aria-hidden />Anterior</Link>}
        <span>Página {page}</span>
        {hasMore && page < 9999 && <Link href={centralUrl(filters, page + 1)}>Siguiente<ChevronRight aria-hidden /></Link>}
      </nav>}
    </section>
  </>;
}

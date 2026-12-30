import type { InternalInbox, InternalInboxEntry } from "@ccraices/shared/internal-inbox";
import kinds from "@ccraices/shared/pqrs-types.json";
import workflow from "@ccraices/shared/pqrs-workflow.json";
import { ArrowRight, ChevronLeft, ChevronRight, ChevronsUp, ClockAlert, FileText, Info, MessagesSquare, Package, Plus, SearchX, Store, UserRound } from "lucide-react";
import Link from "next/link";
import { panelRequest } from "../../api";
import { date } from "../postulaciones/filters";
import { InboxFilters } from "./inbox-filters";
import { casePath, centralPath, centralUrl, deadlineLabels, deadlineTime, detailUrl, readFilters, sourceLabels, statusLabel } from "./filters";
import s from "./inbox.module.css";

export const metadata = { title: "Central de solicitudes" };

const icons = { application: Store, catalog: Package, pqrs: MessagesSquare, internal: FileText };

function Manage() {
  return <span className={s.manage}>Gestionar<ArrowRight aria-hidden /></span>;
}

function Row({ entry }: { entry: InternalInboxEntry }) {
  const kind = entry.source === "pqrs" ? kinds[entry.kind as keyof typeof kinds] ?? entry.kind : entry.kind;
  const Icon = icons[entry.source];
  const reference = entry.reference + (entry.ticket ? " / " + entry.ticket : "");
  return <li className={s.entry}>
    <Link className={s.row} href={detailUrl(entry)} prefetch={false}>
      <span className={s.case}>
        <span className={s.icon} data-source={entry.source}><Icon aria-hidden /></span>
        <span className={s.summary}>
          <strong>{entry.subject}</strong>
          {entry.source !== "pqrs" && entry.context && <span>{entry.context}</span>}
          <small className={s.identifier} title={reference}>{reference}</small>
          {entry.responsible && <small className={s.owner}><UserRound aria-hidden />Responsable · {entry.responsible}</small>}
        </span>
      </span>
      <span className={s.origin}>{sourceLabels[entry.source]}{kind && <small>{kind}</small>}</span>
      <span className={s.state}>
        <span className={`status ${s.status}`} data-state={entry.status}>{statusLabel(entry)}</span>
        {entry.priority && <small className={s.priority} data-priority={entry.priority}>Prioridad {workflow.priority[entry.priority].toLowerCase()}</small>}
        {entry.pendingReopening && <small className={s.priority}>Reapertura pendiente</small>}
        {entry.escalated && <small className={s.alert}><ChevronsUp aria-hidden />Escalado</small>}
        {entry.alert && <small className={s.alert} data-alert={entry.alert}><ClockAlert aria-hidden />{deadlineLabels[entry.alert]}</small>}
        {entry.dueAt && <small>Plazo · <time dateTime={entry.dueAt}>{deadlineTime.format(new Date(entry.dueAt))}</time></small>}
      </span>
      <time className={s.date} dateTime={entry.createdAt}><span className="sr-only">Radicación </span>{date.format(new Date(entry.createdAt))}</time>
      {entry.source === "internal" && <Manage />}
    </Link>
    {entry.source !== "internal" && <Link className={s.manageLink} href={casePath(entry.source, entry.id)} aria-label={`Gestionar expediente ${entry.reference}`} prefetch={false}>
      <Manage />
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
  return <section className={s.inbox} aria-label="Bandeja unificada">
    <header className={s.heading}>
      <h1>Central de solicitudes</h1>
      {canFileInternalRequest && <Link className="button" href="/central/radicar">
        <Plus aria-hidden /><span>Radicar<span className={s.extra}> solicitud interna</span></span>
      </Link>}
      {!canReadPqrs && <p className={s.notice}><Info aria-hidden />Para ver PQRS necesitas permiso de consulta y una cuenta de atención activa y vinculada.</p>}
    </header>
    <InboxFilters key={query.toString()} filters={filters} sources={sources} />
    {entries.length ? <>
      <div className={s.columns} aria-hidden><span>Expediente</span><span>Origen</span><span>Estado</span><span>Radicación</span></div>
      <ul>{entries.map(entry => <Row key={entry.source + ":" + entry.id} entry={entry} />)}</ul>
    </> : <div className={s.empty}>
      <SearchX aria-hidden />
      <h2>{filtered ? "No hay expedientes para esta búsqueda." : "No hay expedientes en esta página."}</h2>
      {filtered && <p>Prueba con otro radicado o cambia los filtros.</p>}
    </div>}
    {(page > 1 || hasMore) && <nav className="pagination" aria-label="Páginas de la central">
      {page > 1 && <Link href={centralUrl(filters, page - 1)}><ChevronLeft aria-hidden />Anterior</Link>}
      <span>Página {page}</span>
      {hasMore && page < 9999 && <Link href={centralUrl(filters, page + 1)}>Siguiente<ChevronRight aria-hidden /></Link>}
    </nav>}
  </section>;
}

import type { InternalInbox, InternalInboxEntry } from "@ccraices/shared/internal-inbox";
import kinds from "@ccraices/shared/pqrs-types.json";
import workflow from "@ccraices/shared/pqrs-workflow.json";
import {
  ArrowRight, ChevronLeft, ChevronRight, ChevronsUp, ClockAlert, FileText, Info,
  MessagesSquare, Package, PackageOpen, Plus, SearchX, Store, UserRound,
} from "lucide-react";
import Link from "next/link";
import { panelRequest } from "../../api";
import { date } from "../postulaciones/filters";
import { InboxFilters } from "./inbox-filters";
import { casePath, centralPath, centralUrl, deadlineLabels, deadlineTime, readFilters, sourceLabels, statusLabel } from "./filters";
import s from "./inbox.module.css";

export const metadata = { title: "Central de solicitudes" };

const icons = { application: Store, catalog: Package, pqrs: MessagesSquare, internal: FileText };

function Row({ entry }: { entry: InternalInboxEntry }) {
  const isReturn = entry.source === "pqrs" && entry.kind === "return";
  const Icon = isReturn ? PackageOpen : icons[entry.source];
  const kind = entry.source === "pqrs" ? kinds[entry.kind as keyof typeof kinds] : entry.kind;
  const reference = entry.ticket ? entry.reference : "#" + entry.reference.slice(0, 8).toUpperCase();
  const title = entry.returnProduct || entry.subject;
  const order = entry.returnOrder && "#" + entry.returnOrder.slice(0, 8).toUpperCase();
  const state = entry.returnStage ?? entry.status;
  return <li className={s.entry}>
    <Link className={s.row} href={casePath(entry.source, entry.id)} prefetch={false}>
      <span className={s.case}>
        <span className={s.icon} data-source={isReturn ? "return" : entry.source}><Icon aria-hidden /></span>
        <span className={s.summary}>
          <strong>{title}</strong>
          {entry.returnStore && <span>{entry.returnStore}</span>}
          {entry.source !== "pqrs" && entry.context && <span>{entry.context}</span>}
          <small title={entry.reference}>{reference}{order && ` · Pedido ${order}`}</small>
          {entry.responsible && <small className={s.owner}><UserRound aria-hidden />{entry.responsible}</small>}
        </span>
      </span>
      <span className={s.origin}>{isReturn ? "Devolución" : sourceLabels[entry.source]}
        {!isReturn && kind && <small>{kind}</small>}
      </span>
      <span className={s.state}>
        <span className={s.status} data-state={state}>{statusLabel(entry)}</span>
        {entry.priority && entry.priority !== "normal" && <small className={s.priority} data-priority={entry.priority}>
          Prioridad {workflow.priority[entry.priority].toLowerCase()}
        </small>}
        {entry.pendingReopening && <small className={s.priority}>Reapertura pendiente</small>}
        {entry.escalated && <small className={s.alert}><ChevronsUp aria-hidden />Escalado</small>}
        {entry.alert && <small className={s.alert} data-alert={entry.alert}><ClockAlert aria-hidden />{deadlineLabels[entry.alert]}</small>}
        {entry.dueAt && <small>Plazo · <time dateTime={entry.dueAt}>{deadlineTime.format(new Date(entry.dueAt))}</time></small>}
      </span>
      <time className={s.date} dateTime={entry.createdAt}><span className="sr-only">Radicación </span>{date.format(new Date(entry.createdAt))}</time>
      <span className={s.manage}>{entry.returnStage === "review" ? "Revisar" : "Ver caso"}<ArrowRight aria-hidden /></span>
    </Link>
  </li>;
}

export default async function CentralInbox({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filters = readFilters(await searchParams);
  const { source, status, alert, q, page, returns } = filters;
  const query = new URLSearchParams({ source, status, alert, q, page: String(page), kind: returns ? "return" : "" });
  const result = await panelRequest<InternalInbox>("/inbox?" + query);
  if ("error" in result) return <><h1>Central de solicitudes</h1><p role="alert">{result.error}</p></>;
  const { entries, pqrsRestriction, hasMore, sources, canFileInternalRequest, counts } = result.data;
  const filtered = source || status || alert || q;
  const restricted = pqrsRestriction && (source === "pqrs" || /^(RAD|TKT)-\d+$/i.test(q));
  return <section className={s.inbox} aria-label="Bandeja unificada">
    <header className={s.heading}>
      <h1>Central de solicitudes</h1>
      {canFileInternalRequest && <Link className="button" href="/central/radicar">
        <Plus aria-hidden /><span>Radicar solicitud interna</span>
      </Link>}
    </header>
    {pqrsRestriction && <div className={s.notice} role="status">
      <Info aria-hidden /><div><strong>Las devoluciones y demás PQRS están fuera de tu bandeja.</strong>
        <p>{pqrsRestriction === "profile"
          ? "Pide al administrador que vincule un perfil activo de Atención a tu cuenta."
          : "Pide al administrador el permiso de consulta de PQRS en Equipo."}</p>
      </div>
    </div>}
    <InboxFilters key={query.toString()} filters={filters} sources={sources} counts={counts} />
    <div className={s.list}>
      {entries.length ? <>
        <div className={s.columns} aria-hidden><span>Solicitud</span><span>Tipo</span><span>Estado</span><span>Recibida</span></div>
        <ul>{entries.map(entry => <Row key={entry.source + ":" + entry.id} entry={entry} />)}</ul>
      </> : <div className={s.empty}>
        <SearchX aria-hidden />
        <h2>{restricted ? "Necesitas acceso a PQRS para consultar estos radicados." :
          filtered ? "No hay expedientes para esta búsqueda." : "No hay solicitudes en esta página."}</h2>
        {filtered && <Link className="return" href={centralPath}>Volver a todas las solicitudes <ArrowRight aria-hidden /></Link>}
      </div>}
      {(page > 1 || hasMore) && <nav className="pagination" aria-label="Páginas de la central">
        {page > 1 && <Link href={centralUrl(filters, page - 1)}><ChevronLeft aria-hidden />Anterior</Link>}
        <span>Página {page}</span>
        {hasMore && page < 9999 && <Link href={centralUrl(filters, page + 1)}>Siguiente<ChevronRight aria-hidden /></Link>}
      </nav>}
    </div>
  </section>;
}

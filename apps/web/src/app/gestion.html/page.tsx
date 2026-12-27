import Link from "next/link";
import type { PqrsInbox } from "@ccraices/shared/pqrs";
import kinds from "@ccraices/shared/pqrs-types.json";
import workflow from "@ccraices/shared/pqrs-workflow.json";
import { StaffLogin } from "./forms";
import { inboxPath, readStaff, staffRequest } from "./staff-api";
import styles from "./inbox.module.css";

const date = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "America/Bogota" });
const filters = ["q", "status", "priority", "kind", "assignee", "page", "reopening"] as const;

export default async function PqrsInboxPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await readStaff();
  if ("error" in staff) {
    return staff.status === 401 ? <StaffLogin /> : <p className={styles.error} role="alert">{staff.error}</p>;
  }
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const filter of filters) {
    const value = params[filter];
    if (typeof value === "string" && value.trim()) query.set(filter, value.trim());
  }
  const result = await staffRequest<PqrsInbox>("/support/inbox?" + query);
  if ("error" in result) return <>
    <h1>Bandeja de PQRS</h1>
    <p className={styles.error} role="alert">{result.error}</p>
    <Link className="text-link" href={inboxPath}>Volver a la bandeja</Link>
  </>;

  const { cases, staff: operators, page, hasMore } = result.data;
  const onlyPendingReopenings = query.get("reopening") === "pending";
  function pageLink(next: number) {
    const nextQuery = new URLSearchParams(query);
    nextQuery.set("page", String(next));
    return inboxPath + "?" + nextQuery;
  }

  return <>
    <h1>Bandeja de PQRS</h1>
    <nav className={styles.inboxViews} aria-label="Vistas de la bandeja">
      <Link className="text-link" href={inboxPath} aria-current={!onlyPendingReopenings ? "page" : undefined}>Todos los casos</Link>
      <Link className="text-link" href={inboxPath + "?reopening=pending"}
        aria-current={onlyPendingReopenings ? "page" : undefined}>Reaperturas pendientes</Link>
    </nav>
    <form method="get" action={inboxPath} className={styles.filters} aria-label="Filtrar expedientes">
      {onlyPendingReopenings && <input type="hidden" name="reopening" value="pending" />}
      <label className={styles.search}>Buscar expediente
        <input type="search" name="q" defaultValue={query.get("q") ?? ""} maxLength={120} placeholder="Radicado, ticket o asunto" />
      </label>
      <label>Estado
        <select name="status" defaultValue={query.get("status") ?? ""}>
          <option value="">Todos</option>
          {Object.entries(workflow.status).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label>Tipo
        <select name="kind" defaultValue={query.get("kind") ?? ""}>
          <option value="">Todos</option>
          {Object.entries(kinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label>Prioridad
        <select name="priority" defaultValue={query.get("priority") ?? ""}>
          <option value="">Todas</option>
          {Object.entries(workflow.priority).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label>Responsable
        <select name="assignee" defaultValue={query.get("assignee") ?? ""}>
          <option value="">Todos</option>
          <option value="unassigned">Sin asignar</option>
          {operators.map(operator => <option key={operator.id} value={operator.id}>{operator.name}</option>)}
        </select>
      </label>
      <button className="btn primary">Filtrar</button>
      {query.size > (onlyPendingReopenings ? 1 : 0) && <Link className="text-link"
        href={inboxPath + (onlyPendingReopenings ? "?reopening=pending" : "")}>Limpiar filtros</Link>}
    </form>

    {!cases.length ? <p className={styles.empty}>No hay expedientes para esta búsqueda.</p> :
      <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="Expedientes de PQRS">
        <table className={styles.table}>
          <thead><tr><th scope="col">Expediente</th><th scope="col">Estado</th><th scope="col">Prioridad</th>
            <th scope="col">Responsable</th><th scope="col">Radicación</th></tr></thead>
          <tbody>{cases.map(item => <tr key={item.id}>
            <td><Link href={inboxPath + "/" + item.id} prefetch={false}>{item.subject}</Link>
              <small>{item.reference} / {item.ticket}</small>
              <small>{kinds[item.kind as keyof typeof kinds] ?? item.kind}</small>
            </td>
            <td>{workflow.status[item.status]}
              {item.pendingReopening && <small className={styles.pendingReopening}>Reapertura pendiente</small>}
            </td>
            <td><span className={styles.priority} data-priority={item.priority}>{workflow.priority[item.priority]}</span></td>
            <td>{item.assignee?.name ?? "Sin asignar"}</td>
            <td><time dateTime={item.createdAt}>{date.format(new Date(item.createdAt))}</time></td>
          </tr>)}</tbody>
        </table>
      </div>}
    {(page > 1 || hasMore) && <nav className={styles.pagination} aria-label="Páginas de la bandeja">
      {page > 1 && <Link className="text-link" href={pageLink(page - 1)}>Anterior</Link>}
      <span>Página {page}</span>
      {hasMore && <Link className="text-link" href={pageLink(page + 1)}>Siguiente</Link>}
    </nav>}
  </>;
}

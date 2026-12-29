import type { InternalPermission, InternalStaffDirectory } from "@ccraices/shared/internal-permissions";
import labels from "@ccraices/shared/internal-permissions.json";
import { panelRequest } from "../../api";
import { date } from "../postulaciones/filters";
import { EmployeePermissions, NewEmployee } from "./forms";
import s from "./staff.module.css";

export const metadata = { title: "Equipo y permisos" };
const roles = { employee: "Empleado", a1: "Administrador A1", a2: "Administrador A2" };
const names = Object.fromEntries(Object.entries(labels).flatMap(([module, actions]) =>
  Object.entries(actions).map(([action, name]) => [`${module}.${action}`, name]))) as Record<InternalPermission, string>;

export default async function TeamPage() {
  const result = await panelRequest<InternalStaffDirectory>("/staff");
  return <>
    <header className="page-heading"><h1>Equipo y permisos</h1></header>
    {"error" in result ? <p role="alert">{result.error}</p> : <div className={s.directory}>
      <section className={`sheet ${s.card}`} aria-labelledby="add-employee">
        <h2 id="add-employee">Alta de empleado</h2>
        <NewEmployee />
      </section>
      {result.data.members.map(member => <section key={member.id} className={`sheet ${s.card}`} aria-label={member.name}>
        <header><h2>{member.name}</h2><p>{member.email}</p><span className="status">{roles[member.role]} · {member.active ? "Activo" : "Suspendido"}</span></header>
        {member.role === "employee" ? <details>
          <summary>Editar permisos</summary>
          <EmployeePermissions key={member.revision} member={member} delegable={result.data.delegable} />
        </details> : <details>
          <summary>Permisos del rol</summary>
          <ul>{member.permissions.map(permission => <li key={permission}>{names[permission]}</li>)}</ul>
        </details>}
        {member.history.length > 0 && <details>
          <summary>Cambios recientes</summary>
          <ol className={s.history}>{member.history.map((event, index) => <li key={member.revision - index}>
            <strong>{event.active ? "Acceso activo" : "Acceso suspendido"}</strong>
            <small>{event.actor ?? "Operador local"} · {date.format(new Date(event.createdAt))}</small>
            <p>{event.reason}</p>
            <small>{event.permissions.map(permission => names[permission]).join(", ") || "Sin permisos"}</small>
          </li>)}</ol>
        </details>}
      </section>)}
    </div>}
  </>;
}

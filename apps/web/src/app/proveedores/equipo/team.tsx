"use client";

import type { StoreTeam, TeamMember, TeamPermission, VerifiedMember } from "@ccraices/shared/supplier-catalog";
import { useState, useTransition } from "react";
import { ArrowLeft, ArrowRight, BadgeCheck, Check, ChevronRight, Mail, ShieldCheck, UserPlus } from "lucide-react";
import { permissionLabels } from "../../administracion/catalogo/permission-labels";
import { changeTeam, checkEmail } from "./actions";
import s from "./team.module.css";

type Person = TeamMember | VerifiedMember;
const profiles: { title: string; keys: TeamPermission[] }[] = [
  { title: "Catálogo", keys: ["requests", "edit_details", "create_product"] },
  { title: "Bodega", keys: ["adjust_stock", "orders"] },
  { title: "Comercial", keys: ["requests", "change_price", "adjust_stock"] },
  { title: "Revisión", keys: ["review", "publish"] },
];
const groups: [string, TeamPermission[]][] = [
  ["Productos", ["create_product", "edit_copy", "edit_details", "retire_product"]],
  ["Operación", ["change_price", "adjust_stock", "orders"]],
  ["Solicitudes", ["requests", "review", "publish"]],
];
const date = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "America/Bogota" });

function Identity({ person }: { person: { name: string; email: string } }) {
  return <div className={s.identity}>
    <span aria-hidden>{person.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase()}</span>
    <div><strong>{person.name}</strong><small>{person.email}</small></div>
  </div>;
}

export function Team({ team }: { team: StoreTeam }) {
  const [email, setEmail] = useState("");
  const [person, setPerson] = useState<Person>();
  const [keys, setKeys] = useState<TeamPermission[]>([]);
  const [removing, setRemoving] = useState(false);
  const [review, setReview] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, run] = useTransition();
  const member = person && "id" in person ? person : null;
  const owner = keys.includes("owner");

  function open(next?: Person, remove = false) {
    setPerson(next);
    setKeys(next && "permissions" in next ? next.permissions : []);
    setRemoving(remove);
    setReview(false);
    setError("");
    setNotice("");
    window.scrollTo({ top: 0, behavior: "instant" });
    requestAnimationFrame(() => document.getElementById("team-title")?.focus({ preventScroll: true }));
  }

  function showReview(value: boolean) {
    setReview(value);
    setError("");
    window.scrollTo({ top: 0, behavior: "instant" });
    requestAnimationFrame(() => document.getElementById("team-title")?.focus({ preventScroll: true }));
  }

  function toggle(key: TeamPermission) {
    setError("");
    if (keys.includes(key)) return setKeys(keys.filter(item => item !== key));
    if (key === "owner") return setKeys(["owner"]);
    const conflict = key === "edit_copy" ? "edit_details" : key === "edit_details" ? "edit_copy" : null;
    setKeys([...keys.filter(item => item !== conflict), key]);
  }

  function save() {
    if (!person) return;
    setError("");
    run(async () => {
      const issue = await changeTeam("checkId" in person
        ? { action: "invite", checkId: person.checkId, permissions: keys }
        : removing ? { action: "remove", id: person.id, revision: person.revision, pending: person.status !== "active" }
          : { action: "edit", id: person.id, revision: person.revision, permissions: keys });
      if (issue) return setError(issue);
      open();
      setEmail("");
      setNotice(!member ? "Invitación disponible en el portal de " + person.name + " durante siete días."
        : !removing ? "Permisos actualizados." : member.status === "active" ? "Acceso revocado." : "Invitación cancelada.");
    });
  }

  if (!person) return <div className={s.team}>
    <h1 id="team-title" tabIndex={-1}>Equipo de tienda</h1>
    <p className={s.store}>{team.storeName}</p>
    {notice && <p className={s.success} role="status"><Check aria-hidden />{notice}</p>}
    <section className={s.invite}>
      <h2><UserPlus aria-hidden />Invitar colaborador</h2>
      <form onSubmit={event => {
        event.preventDefault();
        setError("");
        setNotice("");
        run(async () => {
          const result = await checkEmail(email);
          if ("error" in result) return setError(result.error);
          open(result.data);
        });
      }}>
        <label><Mail aria-hidden /><input type="email" required autoComplete="off" aria-label="Correo de la cuenta de Raíces"
          placeholder="Correo de la cuenta de Raíces" maxLength={254} value={email} disabled={busy}
          onChange={event => { setEmail(event.target.value); setError(""); }} /></label>
        <button className="btn primary" disabled={busy}>{busy ? "Comprobando…" : "Comprobar cuenta"} <ArrowRight aria-hidden /></button>
      </form>
      {error ? <p role="alert" className={s.error}>{error}</p> : <p>Usa el correo que la persona vinculó con Google. Después podrás elegir sus permisos.</p>}
    </section>
    <section>
      <h2>Integrantes <span>{1 + team.members.filter(item => item.status === "active").length}</span></h2>
      <div className={s.row}><Identity person={team} /><span className={s.role}><ShieldCheck aria-hidden />{team.creator ? "Creador" : "Dueño de tienda"}</span><small>Tú</small></div>
      {team.members.filter(item => item.status === "active").map(item =>
        <div key={item.id} className={s.row}>
          <Identity person={item} />
          <span className={s.role}>{item.protected || item.permissions.includes("owner") ? "Administrador" :
            item.permissions.length + (item.permissions.length === 1 ? " permiso" : " permisos")}</span>
          {!item.protected && <button disabled={busy} onClick={() => open(item)}>Gestionar <ChevronRight aria-hidden /><span className="sr-only"> a {item.name}</span></button>}
        </div>)}
    </section>
    {team.members.some(item => item.status !== "active") && <section className={s.pending}>
      <h2>Invitaciones</h2>
      {team.members.filter(item => item.status !== "active").map(item =>
        <div key={item.id} className={s.row}>
          <Identity person={item} />
          <span className={s.role}>{item.status === "pending" ? "Vence el " + date.format(new Date(item.expiresAt)) : "Vencida"}</span>
          {!item.protected && <button disabled={busy} onClick={() => open(item, true)}>Ver invitación <ChevronRight aria-hidden /></button>}
        </div>)}
    </section>}
  </div>;

  const invitation = member && member.status !== "active";
  return <div className={s.team}>
    <button className={s.back} onClick={() => review ? showReview(false) : open()} disabled={busy}><ArrowLeft aria-hidden />{review ? "Volver a permisos" : "Equipo de tienda"}</button>
    <h1 id="team-title" tabIndex={-1}>{review ? "Confirmar acceso" : invitation ? "Invitación" : removing ? "Revocar acceso" : member ? "Editar permisos" : "Elegir permisos"}</h1>
    <p className={s.store}>{team.storeName}</p>
    <div className={s.editor}>
      <aside className={s.summary}>
        <Identity person={person} />
        {!member && <span className={s.success}><BadgeCheck aria-hidden />Cuenta verificada</span>}
        {!removing && !review && !owner && <>
          <h2>Perfiles rápidos</h2>
          <div className={s.profiles}>{profiles.map(profile =>
            <button key={profile.title} disabled={busy} onClick={() => setKeys(profile.keys)}
              aria-pressed={keys.length === profile.keys.length && profile.keys.every(key => keys.includes(key))}>{profile.title}</button>)}
          </div>
          <small>Cada perfil reemplaza la selección. Puedes ajustarla antes de guardar.</small>
        </>}
        {!member && <button className="text-link" disabled={busy} onClick={() => open()}>Cambiar correo</button>}
      </aside>
      <div key={review ? "confirm" : removing ? "remove" : "edit"} className={s.options}>
        {review ? <>
          <h2>Acceso a {team.storeName}</h2>
          <ul>{keys.map(key => <li key={key}><Check aria-hidden />{permissionLabels[key]}</li>)}</ul>
          {owner && <p>Podrá administrar el equipo y todo el catálogo de la tienda.</p>}
          {(owner || keys.includes("orders")) && <p>Podrá consultar direcciones de entrega y registrar despachos.</p>}
          <p>{member ? "Estos permisos reemplazarán los actuales al guardar." : "La invitación estará disponible en su portal durante siete días. El acceso comienza al aceptar."}</p>
        </> : removing ? <>
          <h2>{invitation ? "Permisos de la invitación" : "Permisos que perderá"}</h2>
          <ul>{keys.map(key => <li key={key}>{permissionLabels[key]}</li>)}</ul>
          <p>{invitation ? "Al cancelar, esta invitación dejará de ser válida." : "La persona perderá el acceso a esta tienda al confirmar."}</p>
        </> : <fieldset disabled={busy}>
          <legend className="sr-only">Permisos del colaborador</legend>
          {!owner && groups.map(([title, items]) => <section key={title}>
            <h2>{title}</h2>
            {items.map(key => <label key={key}>
              <input type="checkbox" checked={keys.includes(key)} onChange={() => toggle(key)} />
              <span>{permissionLabels[key]}
                {key === "orders" && <small>Incluye las direcciones de entrega.</small>}
                {key === "review" && <small>Solo solicitudes de otras personas.</small>}
              </span>
            </label>)}
          </section>)}
          {member && team.creator && <section>
            <h2>Administración</h2>
            <label><input type="checkbox" checked={owner} onChange={() => toggle("owner")} />
              <span>Dueño de tienda<small>Control completo del local, incluidos pedidos y gestión del equipo.</small></span>
            </label>
          </section>}
        </fieldset>}
        {error && <p role="alert" className={s.error}>{error}</p>}
        <div className={s.save}>
          {!removing && <small aria-live="polite">{owner ? "Acceso completo" : keys.length + (keys.length === 1 ? " permiso" : " permisos")}</small>}
          <button className={removing ? s.danger : "btn primary"} disabled={busy || (!removing && !keys.length)} onClick={() => removing || review ? save() : showReview(true)}>
            {busy ? "Guardando…" : removing ? invitation ? "Cancelar invitación" : "Confirmar revocación" : !review ? "Revisar acceso" : member ? "Guardar permisos" : "Invitar al equipo"}
          </button>
          {removing && <button className="text-link" disabled={busy} onClick={() => open()}>Volver</button>}
        </div>
        {member && !removing && !review && <button disabled={busy} className={s.revoke} onClick={() => open(member, true)}>Revocar acceso</button>}
      </div>
    </div>
  </div>;
}

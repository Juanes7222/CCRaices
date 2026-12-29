"use client";

import { useActionState, useState } from "react";
import type { InternalPermission, InternalStaff } from "@ccraices/shared/internal-permissions";
import labels from "@ccraices/shared/internal-permissions.json";
import { addEmployee, updateEmployee } from "./actions";
import s from "./staff.module.css";

const modules = { applications: "Postulaciones", documents: "Documentos", contracts: "Contratos", catalog: "Catálogo", pqrs: "PQRS", requests: "Solicitudes internas" };

export function NewEmployee() {
  const [state, action, pending] = useActionState(addEmployee, {});
  return <form action={action} className="review-form onboarding-form">
    <fieldset disabled={pending}>
      <label className="reason">Correo de la cuenta Raíces
        <input name="email" type="email" required maxLength={254} />
      </label>
      <label className="reason">Motivo del alta
        <input name="reason" minLength={3} maxLength={500} required />
      </label>
      {state.error && <p role="alert">{state.error}</p>}
      {state.saved && <p role="status">Empleado dado de alta sin permisos.</p>}
      <button className="button">{pending ? "Guardando…" : "Dar de alta empleado"}</button>
    </fieldset>
  </form>;
}

export function EmployeePermissions({ member, delegable }: { member: InternalStaff; delegable: InternalPermission[] }) {
  const [state, action, pending] = useActionState(updateEmployee.bind(null, member.id, member.revision), {});
  const [selected, setSelected] = useState(member.permissions);
  function toggle(permission: InternalPermission, checked: boolean) {
    setSelected(current => {
      if (checked) return [...current, permission];
      const [module, action] = permission.split(".");
      return current.filter(value => value !== permission && !(action === "read" && value.startsWith(module + ".")) &&
        !(permission === "applications.read" && (value.startsWith("documents.") || value.startsWith("contracts."))));
    });
  }
  return <form action={action} className="review-form onboarding-form">
    <fieldset disabled={pending}>
      <label className="formalization-confirmation">
        <input name="active" type="checkbox" defaultChecked={member.active} /> Cuenta activa
      </label>
      <div className={s.modules}>
        {(Object.keys(modules) as (keyof typeof modules)[]).map(module => <fieldset key={module}>
          <legend>{modules[module]}</legend>
          {Object.entries(labels[module]).map(([action, label]) => {
            const permission = `${module}.${action}` as InternalPermission;
            const locked = ((module === "documents" || module === "contracts") && !selected.includes("applications.read")) ||
              (action !== "read" && !selected.includes(`${module}.read`));
            return delegable.includes(permission) && <label key={permission} className="formalization-confirmation">
              <input name="permission" type="checkbox" value={permission} checked={selected.includes(permission)} disabled={locked}
                onChange={event => toggle(permission, event.target.checked)} />{label}
            </label>;
          })}
        </fieldset>)}
      </div>
      <label className="reason">Motivo del cambio
        <input name="reason" minLength={3} maxLength={500} required />
      </label>
      {state.error && <p role="alert">{state.error}</p>}
      <button className="button">{pending ? "Guardando…" : "Guardar permisos"}</button>
    </fieldset>
  </form>;
}

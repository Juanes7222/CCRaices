"use client";

import { useActionState } from "react";
import { updateContract } from "../actions";

type Action = Parameters<typeof updateContract>[2];
const submit = { draft: "Guardar borrador", review: "Guardar revisión", formalized: "Registrar formalización de prueba" };

export function ContractForm({ id, version, action, supplierName, notificationAddress }: {
  id: string; version: number; action: Action; supplierName?: string; notificationAddress?: string;
}) {
  const [state, formAction, pending] = useActionState(updateContract.bind(null, id, version, action), {});
  return <form action={formAction} className="review-form onboarding-form">
    <fieldset disabled={pending}>
      {action === "draft" && <>
        <label className="reason">Nombre del proveedor
          <input name="supplierName" defaultValue={supplierName} minLength={2} maxLength={100} required />
        </label>
        <label className="reason">Dirección de notificaciones
          <input name="notificationAddress" defaultValue={notificationAddress} minLength={5} maxLength={160} required />
        </label>
      </>}
      {action === "review" && <>
        <label className="reason">Resultado de la revisión
          <select name="decision" defaultValue="" required>
            <option value="">Selecciona una decisión</option>
            <option value="reviewed">Habilitar aceptación del proveedor</option>
            <option value="returned">Devolver para corrección</option>
          </select>
        </label>
        <label className="reason">Observación de la revisión
          <textarea name="note" rows={3} minLength={3} maxLength={500} required />
        </label>
      </>}
      {action === "formalized" && <>
        <label className="reason">Referencia interna de formalización
          <input name="note" minLength={3} maxLength={160} required />
        </label>
        <label className="formalization-confirmation">
          <input name="confirmed" type="checkbox" required />
          <span>Confirmo el registro de formalización para esta demostración.</span>
        </label>
      </>}
      {state.error && <p role="alert">{state.error}</p>}
      <button className="button" type="submit">{pending ? "Guardando…" : submit[action]}</button>
    </fieldset>
  </form>;
}

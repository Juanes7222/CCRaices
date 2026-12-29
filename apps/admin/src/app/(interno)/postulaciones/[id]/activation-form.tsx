"use client";

import { useActionState } from "react";
import { activateSupplierStore } from "../actions";

export function ActivationForm({ id, revision, contractVersion }: { id: string; revision: number; contractVersion: number }) {
  const [state, action, pending] = useActionState(activateSupplierStore.bind(null, id, revision, contractVersion), {});
  return <form action={action} className="review-form onboarding-form">
    <fieldset disabled={pending}>
      <label className="formalization-confirmation">
        <input name="confirmed" type="checkbox" required />
        <span>Revisé la ficha y confirmo la activación de la tienda.</span>
      </label>
      {state.error && <p role="alert">{state.error}</p>}
      <button className="button" type="submit">{pending ? "Publicando tienda…" : "Activar tienda"}</button>
    </fieldset>
  </form>;
}

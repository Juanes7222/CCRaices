"use client";

import { useActionState } from "react";
import { activateSupplierStore } from "../actions";

export function ActivationForm({ id, revision }: { id: string; revision: number }) {
  const [state, action, pending] = useActionState(activateSupplierStore.bind(null, id, revision), {});
  return <form action={action} className="review-form onboarding-form">
    <fieldset disabled={pending}>
      <label className="reason">Referencia interna (opcional)
        <input name="reference" type="text" maxLength={160} />
      </label>
      <label className="formalization-confirmation">
        <input name="confirmed" type="checkbox" required />
        <span>Revisé la ficha y confirmo que la formalización se completó.</span>
      </label>
      {state.error && <p role="alert">{state.error}</p>}
      <button className="button" type="submit">{pending ? "Publicando tienda…" : "Registrar y publicar tienda"}</button>
    </fieldset>
  </form>;
}

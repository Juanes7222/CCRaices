"use client";

import { useActionState } from "react";
import { onboardSupplier } from "../actions";

export function OnboardingForm({ id, applicant }: { id: string; applicant: string }) {
  const [state, action, pending] = useActionState(onboardSupplier.bind(null, id), {});
  return <form action={action} className="review-form onboarding-form">
    <fieldset disabled={pending}>
      <p>La tienda quedará en borrador y <strong>{applicant}</strong> tendrá acceso como titular.</p>
      <label className="reason">Código del local
        <input name="unitNumber" required maxLength={12} pattern={String.raw`[A-Za-z0-9][A-Za-z0-9\-]{0,11}`}
          autoCapitalize="characters" autoComplete="off" spellCheck={false} aria-describedby="unit-code-hint" />
        <small id="unit-code-hint">Hasta 12 letras, números o guiones.</small>
      </label>
      {state.error && <p role="alert">{state.error}</p>}
      <button className="button" type="submit" disabled={pending}>{pending ? "Creando tienda…" : "Crear tienda en borrador"}</button>
    </fieldset>
  </form>;
}

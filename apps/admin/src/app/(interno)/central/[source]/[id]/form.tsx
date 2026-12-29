"use client";

import type { CaseAction } from "@ccraices/shared/internal-inbox";
import { useActionState, type ReactNode } from "react";
import { saveCase } from "./actions";
import s from "./management.module.css";

export function CaseForm({ source, id, action, revision, pqrsRevision, label, children }: {
  source: string; id: string; action: CaseAction; revision: number; pqrsRevision: number | null; label: string; children: ReactNode;
}) {
  const [state, submit, pending] = useActionState(saveCase.bind(null, source, id, action, revision, pqrsRevision), {});
  return <form action={submit} aria-label={label} className={s.form}>
    <fieldset disabled={pending}>
      <legend>{label}</legend>
      {children}
      <label>Motivo
        <input name="reason" minLength={3} maxLength={500} required />
      </label>
      {state.error && <p role="alert">{state.error}</p>}
      {state.saved && <p role="status">Actuación guardada.</p>}
      <button className="button">{pending ? "Guardando…" : "Guardar"}</button>
    </fieldset>
  </form>;
}

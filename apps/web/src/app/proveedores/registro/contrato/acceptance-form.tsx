"use client";

import { useActionState } from "react";
import { acceptContract } from "./actions";
import s from "./contract.module.css";

export function AcceptanceForm({ id, version, acceptance }: { id: string; version: number; acceptance: string }) {
  const [state, action, pending] = useActionState(acceptContract.bind(null, id, version), {});
  return <form action={action}>
    <fieldset className={s.acceptance} disabled={pending}>
      <label><input name="confirmed" type="checkbox" required />{acceptance}</label>
      {state.error && <p role="alert">{state.error}</p>}
      <button className="btn primary">{pending ? "Registrando…" : "Aceptar borrador de prueba"}</button>
    </fieldset>
  </form>;
}

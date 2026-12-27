"use client";

import { ArrowRight } from "lucide-react";
import { useActionState, useState } from "react";
import { acceptInvitation } from "./actions";
import styles from "../supplier.module.css";

export function InvitationForm({ id }: { id: string }) {
  const [result, action, pending] = useActionState(acceptInvitation.bind(null, id), {});
  const [declining, setDeclining] = useState(false);
  return <form key={declining ? "decline" : "invitation"} action={action}>
    {result.error && <p className={styles.error} role="alert">{result.error}</p>}
    {declining ? <>
      <p>Si la rechazas, necesitarás otra invitación para entrar.</p>
      <button className="btn primary" name="intent" value="decline" disabled={pending}>Confirmar rechazo</button>
      <button type="button" className="text-link" onClick={() => setDeclining(false)} disabled={pending}>Volver</button>
    </> : <>
      <button className="btn primary" name="intent" value="accept" disabled={pending}>
        {pending ? "Activando…" : "Aceptar invitación"} <ArrowRight aria-hidden />
      </button>
      <button type="button" className="text-link" onClick={() => setDeclining(true)} disabled={pending}>Rechazar invitación</button>
    </>}
  </form>;
}

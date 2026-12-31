"use client";

import { useActionState } from "react";
import { markOrderNoticeRead } from "./actions";
import styles from "./notices.module.css";

export function MarkRead({ id }: { id: string }) {
  const [result, submit, pending] = useActionState(() => markOrderNoticeRead(id), {});
  return <form action={submit} className={styles.readAction}>
    <button className="text-link" disabled={pending}>{pending ? "Guardando…" : "Marcar como leída"}</button>
    {result.error && <p className="account-error" role="alert">{result.error}</p>}
  </form>;
}

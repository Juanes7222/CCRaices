"use client";

import { useActionState } from "react";
import { LoaderCircle, MailOpen } from "lucide-react";
import { markOrderNoticeRead } from "./actions";
import styles from "./notices.module.css";

export function MarkRead({ id }: { id: string }) {
  const [result, submit, pending] = useActionState(() => markOrderNoticeRead(id), {});
  return <form action={submit} className={styles.readAction}>
    <button disabled={pending} title="Marcar como leída">
      {pending ? <LoaderCircle aria-hidden /> : <MailOpen aria-hidden />}
      <span>{pending ? "Guardando…" : "Marcar como leída"}</span>
    </button>
    {result.error && <p className="account-error" role="alert">{result.error}</p>}
  </form>;
}

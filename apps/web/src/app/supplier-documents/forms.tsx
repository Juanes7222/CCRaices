"use client";

import { useActionState } from "react";
import limits from "@ccraices/shared/supplier-documents.json";
import { uploadDocument } from "./actions";
import s from "./documents.module.css";

export function UploadDocumentForm({ applicationId, kind, replaces }: { applicationId: string; kind: string; replaces?: string }) {
  const [state, action, pending] = useActionState(uploadDocument.bind(null, applicationId, kind, replaces), {});
  return <form action={action}>
    <fieldset className={s.form} disabled={pending}>
      <label>{replaces ? "Archivo corregido" : "Archivo"}
        <input type="file" name="file" accept={limits.extensions.join(",")} required />
      </label>
      {state.error && <p className={s.error} role="alert">{state.error}</p>}
      <button className="btn primary">{pending ? "Verificando archivo…" : replaces ? "Enviar reemplazo" : "Enviar archivo"}</button>
    </fieldset>
  </form>;
}


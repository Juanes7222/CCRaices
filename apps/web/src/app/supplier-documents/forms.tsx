"use client";

import { useActionState, useState } from "react";
import limits from "@ccraices/shared/supplier-documents.json";
import { PrivateFilePreview } from "../media/private-file-preview";
import { uploadDocument } from "./actions";
import s from "./documents.module.css";

export function UploadDocumentForm({ applicationId, kind, replaces }: { applicationId: string; kind: string; replaces?: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [selection, setSelection] = useState(0);
  const [state, action, pending] = useActionState(async (previous: { error?: string }, form: FormData) => {
    const result = await uploadDocument(applicationId, kind, replaces, previous, form);
    setFile(null);
    return result;
  }, {});
  return <form action={action}>
    <fieldset className={s.form} disabled={pending}>
      <label>{replaces ? "Archivo corregido" : "Archivo"}
        <input type="file" name="file" accept={limits.extensions.join(",")} required onChange={event => {
          setFile(event.currentTarget.files?.[0] ?? null);
          setSelection(current => current + 1);
        }} />
      </label>
      {file && <PrivateFilePreview key={selection} file={file} />}
      {state.error && <p className={s.error} role="alert">{state.error}</p>}
      <button className="btn primary">{pending ? "Verificando archivo…" : replaces ? "Enviar reemplazo" : "Enviar archivo"}</button>
    </fieldset>
  </form>;
}


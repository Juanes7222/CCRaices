"use client";

import { useActionState, useState, type FormEvent } from "react";
import limits from "@ccraices/shared/pqrs-attachments.json";
import type { InternalRequestOptions } from "@ccraices/shared/internal-inbox";
import { fileRequest } from "./actions";

export function FilingForm({ requestKey, types, canAttach }: InternalRequestOptions & { requestKey: string }) {
  const [draft, setDraft] = useState<FormData>();
  const [state, action, pending] = useActionState<{ error?: string }>(async () => draft ? fileRequest(requestKey, draft) : {}, {});
  const type = types.find(item => item.code === draft?.get("typeCode"));

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const evidence = fields.get("evidence");
    if (evidence instanceof File && !evidence.name) fields.delete("evidence");
    setDraft(fields);
  }

  return <>
    <div hidden={!!draft}>
      <form onSubmit={review} className="review-form onboarding-form">
        <fieldset>
          <label className="reason">Tipo de solicitud
            <select name="typeCode" defaultValue="" required>
              <option value="" disabled>Selecciona un código SOL</option>
              {types.map(item => <option key={item.code} value={item.code}>
                {item.code} · {item.name} ({item.category.code})
              </option>)}
            </select>
          </label>
          <label className="reason">Solicitante<input name="requester" required minLength={2} maxLength={120} /></label>
          <label className="reason">Asunto<input name="subject" required minLength={4} maxLength={120} /></label>
          <label className="reason">Descripción<textarea name="description" required minLength={10} maxLength={4000} /></label>
          {canAttach && <label className="reason">Evidencias
            <input name="evidence" type="file" multiple accept={limits.extensions.join(",")} />
            <small>Hasta dos PDF, JPG o PNG de 2 MB cada uno.</small>
          </label>}
          <button className="button">Revisar solicitud</button>
        </fieldset>
      </form>
    </div>
    {draft && type && <form action={action} className="review-form">
      <fieldset disabled={pending}>
        <legend>Confirma la radicación</legend>
        <dl className="facts">
          <div><dt>Tipo</dt><dd>{type.code} · {type.name}</dd></div>
          <div><dt>Categoría</dt><dd>{type.category.name}</dd></div>
          <div><dt>Solicitante</dt><dd>{String(draft.get("requester"))}</dd></div>
          <div><dt>Asunto</dt><dd>{String(draft.get("subject"))}</dd></div>
          <div><dt>Descripción</dt><dd>{String(draft.get("description"))}</dd></div>
          <div><dt>Evidencias</dt><dd>{draft.getAll("evidence").flatMap(value =>
            value instanceof File && value.name ? [value.name] : []).join(", ") || "Sin evidencias"}</dd></div>
        </dl>
        {type.category.requiresAdminApproval && <p>Este trámite requiere autorización administrativa antes de su ejecución.</p>}
        {state.error && <p role="alert">{state.error}</p>}
        <div>
          <button type="button" className="return" onClick={() => setDraft(undefined)}>Editar datos</button>{" "}
          <button className="button">{pending ? "Radicando…" : "Radicar solicitud"}</button>
        </div>
      </fieldset>
    </form>}
  </>;
}

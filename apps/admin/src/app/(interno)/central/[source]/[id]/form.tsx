"use client";

import type { CaseAction } from "@ccraices/shared/internal-inbox";
import type { PqrsReturnStep } from "@ccraices/shared/pqrs";
import limits from "@ccraices/shared/pqrs-attachments.json";
import { CalendarClock, Check, ChevronsUp, Copy, Pencil, UserRound, X } from "lucide-react";
import { useActionState, useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { saveCase, saveReturnDecision, saveReturnProgress } from "./actions";
import s from "./management.module.css";

export function Reference({ value }: { value: string }) {
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3000);
    return () => clearTimeout(timer);
  }, [notice]);
  return <div className={s.reference}>
    <span>{value}</span>
    <button type="button" aria-label="Copiar referencia" title="Copiar referencia" onClick={async () => {
      try {
        await navigator.clipboard.writeText(value);
        setNotice("Copiada");
      } catch {
        setNotice("Selecciona la referencia para copiarla.");
      }
    }}>{notice === "Copiada" ? <Check aria-hidden /> : <Copy aria-hidden />}</button>
    <span role="status">{notice}</span>
  </div>;
}

type FormProps = {
  source: string; id: string; action: CaseAction; revision: number; pqrsRevision: number | null;
  label: string; children: ReactNode;
};

export function CaseForm({ source, id, action, revision, pqrsRevision, label, children, onClose }: FormProps & {
  onClose?: () => void;
}) {
  const [state, setState] = useState<{ error?: string; saved?: boolean }>({});
  const [pending, startTransition] = useTransition();
  const [invalidReason, setInvalidReason] = useState(false);
  const errorId = useId();

  return <form method="post" aria-label={label} className={s.form} onSubmit={event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const reason = String(fields.get("reason") ?? "").replace(/[\r\n\t]+/g, " ").trim();
    if (reason.length < 3) {
      setInvalidReason(true);
      event.currentTarget.querySelector("textarea")?.focus();
      return;
    }
    fields.set("reason", reason);
    const evidence = fields.get("evidence");
    if (evidence instanceof File && !evidence.name) fields.delete("evidence");
    startTransition(async () => {
      const result = await saveCase(source, id, action, revision, pqrsRevision, fields);
      setState(result);
      if (result.saved) onClose?.();
    });
  }}>
    <fieldset disabled={pending}>
      <legend className={onClose ? "sr-only" : undefined}>{label}</legend>
      {children}
      <label>Motivo
        <textarea name="reason" maxLength={500} rows={2} aria-required="true" placeholder="Explica el motivo del cambio"
          aria-invalid={invalidReason} aria-describedby={invalidReason ? errorId : undefined}
          onChange={event => { if (event.target.value.trim().length >= 3) setInvalidReason(false); }} />
      </label>
      {invalidReason && <p role="alert" id={errorId}>Escribe un motivo de al menos 3 caracteres.</p>}
      {state.error && <p role="alert">{state.error}</p>}
      {state.saved && <p role="status">Actuación guardada.</p>}
      <footer>
        <button className="button">{pending ? "Guardando…" : "Guardar cambios"}</button>
        {onClose && <button type="button" onClick={onClose}>Cancelar</button>}
      </footer>
    </fieldset>
  </form>;
}

const properties = {
  assign: { title: "Responsable", label: "Asignar responsable", icon: UserRound },
  escalate: { title: "Escalamiento", label: "Gestionar escalamiento", icon: ChevronsUp },
  deadline: { title: "Vencimiento", label: "Gestionar vencimiento", icon: CalendarClock },
};

type Property = keyof typeof properties;
type Row = { action: Property; value: ReactNode; editor?: ReactNode };

export function ReturnDecisionForm({ id, revision, requestId }: { id: string; revision: number; requestId: string }) {
  const [result, action, pending] = useActionState(saveReturnDecision.bind(null, id, requestId, revision), {});
  const [outcome, setOutcome] = useState("");
  const [reason, setReason] = useState("");
  return <form action={action} className={s.form} aria-label="Decidir devolución">
    <fieldset disabled={pending}>
      <label>Decisión
        <select name="outcome" value={outcome} onChange={event => setOutcome(event.target.value)} required>
          <option value="" disabled>Selecciona una decisión</option>
          <option value="approved">Aprobar devolución</option>
          <option value="rejected">Rechazar devolución</option>
        </select>
      </label>
      <label>Motivo de la decisión
        <textarea name="reason" value={reason} onChange={event => setReason(event.target.value)} rows={4}
          minLength={3} maxLength={4000} required aria-describedby="return-reason-help" />
      </label>
      <small id="return-reason-help">El cliente verá el motivo en Mis pedidos.</small>
      {result.error && <p role="alert">{result.error}</p>}
      <footer><button className="button">{pending ? "Publicando…" : "Publicar decisión de devolución"}</button></footer>
    </fieldset>
  </form>;
}

export function ReturnProgressForm({ id, requestId, step }: { id: string; requestId: string; step: PqrsReturnStep }) {
  const [result, action, pending] = useActionState(saveReturnProgress.bind(null, id, requestId, step), {});
  const label = step === "received" ? "Registrar recepción" : "Confirmar reembolso";
  return <form action={action} className={s.form} aria-label={label}>
    <fieldset disabled={pending}>
      {step === "refunded" && <>
        <label>Comprobante del reembolso
          <input name="receipt" type="file" accept={limits.extensions.join(",")} required aria-describedby="refund-receipt-help" />
        </label>
        <small id="refund-receipt-help">Adjunta el comprobante del reembolso realizado. PDF o imagen, hasta 2 MB.</small>
      </>}
      {result.error && <p role="alert">{result.error}</p>}
      <footer><button className="button">{pending ? "Guardando…" : label}</button></footer>
    </fieldset>
  </form>;
}

export function Tracking({ rows, ...form }: Pick<FormProps, "source" | "id" | "revision" | "pqrsRevision"> & { rows: Row[] }) {
  const [active, setActive] = useState<Property | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const prefix = useId();
  function close() {
    trigger.current?.focus({ preventScroll: true });
    setActive(null);
  }
  return <section aria-label="Seguimiento" className={s.tracking}>
    <h2>Seguimiento</h2>
    {rows.map(({ action, value, editor }) => {
      const { title, label, icon: Icon } = properties[action];
      const open = active === action;
      const info = <><Icon aria-hidden /><span><span className={s.property}>{title}</span>{value}</span></>;
      return <div className={s.row} key={action} onKeyDown={event => {
        if (open && event.key === "Escape" && !event.defaultPrevented) close();
      }}>
        {editor ? <>
          <button type="button" className={s.toggle} aria-label={label} aria-expanded={open}
            aria-controls={prefix + action} aria-describedby={prefix + action + "-value"}
            ref={open ? trigger : null} onClick={() => setActive(open ? null : action)}>
            <span id={prefix + action + "-value"} className={s.info}>{info}</span>
            {open ? <X aria-hidden /> : <Pencil aria-hidden />}
          </button>
          <div id={prefix + action} hidden={!open}>
            {open && <CaseForm {...form} key={`${form.revision}-${form.pqrsRevision}`} action={action} label={label} onClose={close}>{editor}</CaseForm>}
          </div>
        </> : <div className={s.info}>{info}</div>}
      </div>;
    })}
  </section>;
}

"use client";

import type { CatalogProductBaseline, CatalogRequestKind } from "@ccraices/shared/supplier-catalog";
import { useActionState, useState, type ChangeEvent } from "react";
import { money } from "../../../../data/market";
import { CategoryPicker } from "../category-picker";
import { ProposalProgress } from "./progress";
import { nextIncomplete, proposalSteps } from "./steps";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { fieldLabel, fieldNames } from "../request-fields";
import { applySavedChange, saveCatalogRequest, submitCatalogRequest } from "./actions";
import catalog from "../catalog.module.css";
import styles from "../../supplier.module.css";

type Context = { id: string; kind: CatalogRequestKind; sku?: string; revision: number; listQuery?: string; directStore?: string; versionId?: string; onHand?: number };
const saveLabel = {
  "SOL-01": "Publicar producto", "SOL-02": "Guardar ficha", "SOL-03": "Guardar precio",
  "SOL-04": "Guardar inventario", "SOL-13": "Retirar producto",
};
const limits: Record<string, number> = { sku: 64, name: 160, description: 2500, reason: 500, leadTime: 80, variants: 400 };
const numeric: Record<string, string> = {
  priceCop: "[1-9][0-9]{0,9}", onHand: "(0|[1-9][0-9]{0,5})",
  weightKg: "[0-9]{1,4}([.][0-9]{1,3})?", packedWeightKg: "[0-9]{1,4}([.][0-9]{1,3})?",
  lengthCm: "[0-9]{1,3}([.][0-9]{1,2})?", widthCm: "[0-9]{1,3}([.][0-9]{1,2})?", heightCm: "[0-9]{1,3}([.][0-9]{1,2})?",
};

const placeholders: Record<string, string> = {
  sku: "bolso-01", leadTime: "2 días hábiles", priceCop: "120000",
  weightKg: "0.75", packedWeightKg: "0.9", reason: "Explica el motivo en al menos 10 caracteres.",
};

export function ProposalForm({ context, previous, initial, step, saved, categories, selectedCategory }: {
  categories?: string[]; selectedCategory?: string;
  step?: number; saved?: boolean;
  context: Context; previous?: CatalogProductBaseline; initial?: Record<string, string>;
}) {
  const [state, action, pending] = useActionState(saveCatalogRequest.bind(null, context), {});
  const [values, setValues] = useState<Record<string, string>>(initial ?? (previous ? {
    name: previous.name, category: selectedCategory ?? previous.category ?? "", description: previous.description ?? "",
    priceCop: "", onHand: "",
  } : { variants: "Estándar" }));
  const direct = Boolean(context.directStore);
  const immediate = direct && context.revision === 0 && context.kind !== "SOL-01";
  const steps = proposalSteps(context.kind, direct);
  const missing = nextIncomplete(steps, initial ?? {});
  const current = step !== undefined && steps[step] ? step : Math.max(0, missing);
  const active = steps[current];
  const [changed, setChanged] = useState(false);
  const finished = !steps[current + 1] || missing < 0;
  const isPrice = context.kind === "SOL-03";
  const price = Number(values.priceCop);
  return <form action={action} className={catalog.proposalForm}>
    {!immediate && <ProposalProgress current={current} steps={steps} />}
    {immediate && context.kind !== "SOL-13" && <p className={catalog.saved}>Se actualizará en la tienda al guardar.</p>}
    <input type="hidden" name="step" value={current} />
    {fieldNames[context.kind].filter(name => !active.fields.includes(name)).map(name =>
      <input type="hidden" key={name} name={name} value={values[name] ?? ""} />)}
    {initial && <p className={catalog.saved} role="status">{changed ? "Cambios sin guardar" : saved ? "Borrador guardado" : "Editando borrador"}</p>}
    {previous && isPrice && <p className={catalog.reference}>Precio actual <strong>{money(Number(previous.priceCop))}</strong></p>}
    {previous && context.kind === "SOL-04" && <p className={catalog.reference}>Existencia actual <strong>{previous.onHand}</strong></p>}
    <fieldset disabled={pending} className={styles.form}>
      {immediate && context.kind === "SOL-13" && <div className={styles.confirmDossier}>
        <label><input type="checkbox" name="confirmed" value="yes" required /> Retirar de la tienda y conservar el historial.</label>
      </div>}
      {active.fields.map(name => {
        if (name === "category") return <CategoryPicker key={name} options={categories ?? []}
          value={values.category ?? ""} onSelect={category => {
            setChanged(true);
            setValues(current => ({ ...current, category }));
          }} />;
        const props = {
          name, value: values[name] ?? "", required: true, maxLength: limits[name] ?? 12,
          onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
            setChanged(true);
            const value = numeric[name] && !["priceCop", "onHand"].includes(name)
              ? event.target.value.replace(",", ".") : event.target.value;
            setValues(current => ({ ...current, [name]: value }));
          },
        };
        return <label key={name}>{name === "priceCop" && isPrice ? "Nuevo precio en COP" : fieldLabel(name)}
          {name === "description" || name === "reason" ? <textarea {...props} placeholder={placeholders[name]} minLength={10} rows={3} />
            : <input {...props} inputMode={["priceCop", "onHand"].includes(name) ? "numeric" : numeric[name] ? "decimal" : undefined}
                minLength={numeric[name] ? undefined : 2} pattern={name === "sku" ? "[A-Za-z0-9][A-Za-z0-9\\-]{2,63}" : numeric[name]}
                placeholder={placeholders[name]} />}
          {name === "sku" && <small>Mínimo 3 letras o números. Admite guiones.</small>}
          {name === "priceCop" && price > 0 && <small>{money(price)} COP</small>}
        </label>;
      })}
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      <div className={catalog.formActions}>
        <button className="btn primary" name="intent" value={finished ? "preview" : "next"}>
          {pending ? "Guardando…" : immediate ? saveLabel[context.kind] : finished ? direct ? "Revisar producto" : "Revisar propuesta" : "Guardar y continuar"} <ArrowRight aria-hidden />
        </button>
        {current > 0 && <button className="text-link" name="intent" value="back" formNoValidate><ArrowLeft aria-hidden />Anterior</button>}
        {!immediate && <button className="text-link" name="intent" value="save" formNoValidate>Guardar borrador</button>}
      </div>
    </fieldset>
  </form>;
}

export function PublishChange({ store, id, revision, kind }: { store: string; id: string; revision: number; kind: CatalogRequestKind }) {
  const [state, action, pending] = useActionState(applySavedChange.bind(null, store, id, revision, kind), {});
  return <form action={action} className={catalog.proposalForm}>
    <fieldset disabled={pending} className={styles.confirmDossier}>
      {kind === "SOL-13" && <label><input type="checkbox" name="confirmed" value="yes" required /> Retirar de la tienda y conservar el historial.</label>}
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      <button className="btn primary">{pending ? "Guardando…" : saveLabel[kind]}</button>
    </fieldset>
  </form>;
}

export function SubmitProposal({ id, revision }: { id: string; revision: number }) {
  const [state, action, pending] = useActionState(submitCatalogRequest.bind(null, id, revision), {});
  return <form action={action} className={catalog.proposalForm}>
    <fieldset disabled={pending} className={styles.confirmDossier}>
      <label><input type="checkbox" name="confirmed" value="yes" required /> Confirmo los datos de la propuesta.</label>
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      <button className="btn primary">{pending ? "Radicando…" : "Radicar solicitud"} <ArrowRight aria-hidden /></button>
    </fieldset>
  </form>;
}

"use client";

import type { CatalogProductBaseline, CatalogRequestKind } from "@ccraices/shared/supplier-catalog";
import { useActionState, useState, type ChangeEvent } from "react";
import { money } from "../../../../data/market";
import { PhotoInput, usePhoto } from "../../../media/photo-input";
import { productImage } from "../../../media/photo-path";
import { MoneyInput } from "../../../money-input";
import { CategoryPicker } from "../category-picker";
import { ProposalProgress } from "./progress";
import { proposalSteps } from "./steps";
import { ArrowRight } from "lucide-react";
import { fieldLabel, fieldNames } from "../request-fields";
import { applySavedChange, saveCatalogRequest, submitCatalogRequest } from "./actions";
import catalog from "../catalog.module.css";
import styles from "../../supplier.module.css";

type Context = { id: string; kind: CatalogRequestKind; sku?: string; revision: number; listQuery?: string; directStore?: string; versionId?: string; onHand?: number };
const saveLabel = {
  "SOL-01": "Publicar producto", "SOL-02": "Guardar ficha", "SOL-03": "Guardar precio",
  "SOL-04": "Guardar inventario", "SOL-13": "Retirar producto",
};
const limits: Record<string, number> = { name: 160, description: 2500, reason: 500 };
const numeric: Record<string, string> = {
  onHand: "(0|[1-9][0-9]{0,5})",
};

const placeholders: Record<string, string> = {
  reason: "Explica el motivo en al menos 10 caracteres.",
};

export function ProposalForm({ context, previous, initial, saved, categories, selectedCategory, photoId }: {
  categories?: string[]; selectedCategory?: string;
  step?: number; saved?: boolean; photoId?: string;
  context: Context; previous?: CatalogProductBaseline; initial?: Record<string, string>;
}) {
  const [state, action, pending] = useActionState(saveCatalogRequest.bind(null, context), {});
  const [values, setValues] = useState<Record<string, string>>(initial ?? (previous ? {
    name: previous.name, category: selectedCategory ?? previous.category ?? "", description: previous.description ?? "",
    priceCop: "", onHand: "",
  } : {}));
  const direct = Boolean(context.directStore);
  const immediate = direct && context.revision === 0 && context.kind !== "SOL-01";
  const steps = proposalSteps(context.kind, direct);
  const active = steps[0];
  const [changed, setChanged] = useState(false);
  const editsDetails = context.kind === "SOL-02";
  const publishedPhoto = productImage(previous?.imageKey ?? null);
  const photo = usePhoto(photoId ? "/media/borradores/" + photoId : publishedPhoto, publishedPhoto);
  const isPrice = context.kind === "SOL-03";
  return <form action={editsDetails ? data => action(photo.attach(data)) : action} className={catalog.proposalForm}>
    {!immediate && <ProposalProgress current={0} steps={steps} />}
    {immediate && context.kind !== "SOL-13" && <p className={catalog.saved}>Se actualizará en la tienda al guardar.</p>}
    <input type="hidden" name="step" value={0} />
    {fieldNames[context.kind].filter(name => !active.fields.includes(name)).map(name =>
      <input type="hidden" key={name} name={name} value={values[name] ?? ""} />)}
    {initial && <p className={catalog.saved} role="status">{changed || photo.changed ? "Cambios sin guardar" : saved ? "Borrador guardado" : "Editando borrador"}</p>}
    {previous && isPrice && <p className={catalog.reference}>Precio actual <strong>{money(Number(previous.priceCop))}</strong></p>}
    {previous && context.kind === "SOL-04" && <p className={catalog.reference}>Existencia actual <strong>{previous.onHand}</strong></p>}
    <fieldset disabled={pending} className={styles.form}>
      {editsDetails && <PhotoInput photo={photo} label="Foto del producto" removable={!!photoId}
        restoreLabel="Volver a la foto publicada" cropSquare />}
      {immediate && context.kind === "SOL-13" && <div className={styles.confirmDossier}>
        <label><input type="checkbox" name="confirmed" value="yes" required /> Retirar de la tienda y conservar el historial.</label>
      </div>}
      {active.fields.map(name => {
        if (name === "category") return <CategoryPicker key={name} options={categories ?? []}
          value={values.category ?? ""} onSelect={category => {
            setChanged(true);
            setValues(current => ({ ...current, category }));
          }} />;
        function change(value: string) {
          setChanged(true);
          setValues(current => ({ ...current, [name]: value }));
        }
        if (name === "priceCop") return <label key={name}>{isPrice ? "Nuevo precio en COP" : fieldLabel(name)}
          <MoneyInput name={name} value={values[name] ?? ""} onValueChange={change} placeholder="120.000" maxDigits={10} required />
        </label>;
        const props = {
          name, value: values[name] ?? "", required: true, maxLength: limits[name] ?? 12,
          onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => change(event.target.value),
        };
        return <label key={name}>{fieldLabel(name)}
          {name === "description" || name === "reason" ? <textarea {...props} placeholder={placeholders[name]} minLength={10} rows={3} />
            : <input {...props} inputMode={numeric[name] ? "numeric" : undefined}
                minLength={numeric[name] ? undefined : 2} pattern={numeric[name]}
                placeholder={placeholders[name]} />}
        </label>;
      })}
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      <div className={catalog.formActions}>
        <button className="btn primary" name="intent" value="preview">
          {pending ? "Guardando…" : immediate ? saveLabel[context.kind] : direct ? "Revisar producto" : "Revisar propuesta"} <ArrowRight aria-hidden />
        </button>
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

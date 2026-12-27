"use client";

import type { DirectCatalogProduct } from "@ccraices/shared/supplier-catalog";
import { useActionState, useState } from "react";
import { decideRequest, editCatalogCopy } from "./actions";
import supplier from "../../proveedores/supplier.module.css";
import styles from "./panel.module.css";

export function ReviewForm({ id, publish }: { id: string; publish: boolean }) {
  const [state, action, pending] = useActionState(decideRequest.bind(null, id), {});
  const [reason, setReason] = useState("");
  return <form action={action} className={styles.actionForm}>
    <fieldset className={supplier.form} disabled={pending}>
      {publish ? <>
        <label className={styles.confirm}><input type="checkbox" name="confirmed" value="yes" required /> Confirmo el cambio en el catálogo público.</label>
        <button className="btn primary" name="decision" value="publish">{pending ? "Publicando…" : "Publicar cambio"}</button>
      </> : <>
        <label>Motivo de la decisión
          <textarea name="reason" value={reason} onChange={event => setReason(event.target.value)} rows={3} maxLength={500}
            placeholder="Obligatorio para rechazar" />
        </label>
        <div className={styles.buttons}>
          <button className="btn primary" name="decision" value="approve" disabled={pending}>Aprobar</button>
          <button className={styles.reject} name="decision" value="decline" disabled={pending || reason.trim().length < 3}>Rechazar</button>
        </div>
      </>}
      {state.error && <p role="alert" className={supplier.error}>{state.error}</p>}
    </fieldset>
  </form>;
}

export function EditCopyForm({ store, product, supplierView, filters }: { store: string; product: DirectCatalogProduct; supplierView?: boolean; filters?: string }) {
  const [state, action, pending] = useActionState(editCatalogCopy.bind(null, store, product.sku, product.versionId), {});
  const [name, setName] = useState(product.name);
  const [description, setDescription] = useState(product.description ?? "");
  return <form className={styles.actionForm} action={action}>
    <fieldset className={supplier.form} disabled={pending}>
      {supplierView && <><input type="hidden" name="origin" value="supplier" /><input type="hidden" name="filters" value={filters} /></>}
      <label>Nombre<input name="name" minLength={2} maxLength={160} value={name} onChange={event => setName(event.target.value)} required /></label>
      <label>Descripción<textarea name="description" minLength={10} maxLength={2500} rows={6}
        value={description} onChange={event => setDescription(event.target.value)} required /></label>
      <button className="btn primary">{pending ? "Guardando…" : "Guardar en el catálogo"}</button>
      {state.error && <p role="alert" className={supplier.error}>{state.error}</p>}
    </fieldset>
  </form>;
}

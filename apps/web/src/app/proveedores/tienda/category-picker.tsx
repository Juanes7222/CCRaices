"use client";

import { Plus } from "lucide-react";
import { useActionState, useRef, useState, useTransition } from "react";
import type { CatalogProductBaseline } from "@ccraices/shared/supplier-catalog";
import { StoreLink as Link } from "../../store-link";
import { changeProductCategory, createProductCategory } from "./solicitudes/actions";
import styles from "../supplier.module.css";
import s from "./category.module.css";

export function CategoryPicker({ options, value, onSelect, error: fieldError }: {
  options: string[]; value: string; onSelect: (name: string) => void; error?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const select = useRef<HTMLSelectElement>(null);
  const [added, setAdded] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, run] = useTransition();
  const categories = [...new Set([...options, ...added])].sort((a, b) => a.localeCompare(b, "es"));
  const selected = categories.find(name => name.localeCompare(value.trim().replace(/\s+/g, " "), "es", { sensitivity: "base" }) === 0);

  function create() {
    const name = input.current?.value.trim();
    if (pending) return;
    if (!name || name.length < 2) {
      setError("Escribe al menos dos caracteres.");
      input.current?.focus();
      return;
    }
    run(async () => {
      const result = await createProductCategory(name);
      if ("error" in result) return setError(result.error);
      const category = result.data.name;
      setAdded(current => [...current, category]);
      onSelect(category);
      setNotice(result.data.created ? "Categoría creada y seleccionada." : "Esta categoría ya existía.");
      dialog.current?.close();
      select.current?.focus();
    });
  }

  return <div className={s.picker}>
    <label>Categoría
      <select ref={select} name="category" value={selected ?? ""} required
        aria-invalid={!!fieldError} aria-describedby={fieldError ? "category-error" : undefined} onChange={event => {
        setNotice("");
        onSelect(event.target.value);
      }}>
        <option value="" disabled>{categories.length ? "Selecciona una categoría" : "Sin categorías todavía"}</option>
        {categories.map(name => <option key={name} value={name}>{name}</option>)}
      </select>
    </label>
    {fieldError && <p role="alert" id="category-error" className={styles.error}>{fieldError}</p>}
    <button className={s.add} type="button" onClick={() => {
      setError("");
      if (input.current) input.current.value = "";
      dialog.current?.showModal();
      input.current?.focus();
    }}><Plus aria-hidden />Crear categoría</button>
    {notice && value === added.at(-1) && <small role="status">{notice}</small>}
    <dialog className={s.dialog} ref={dialog} aria-labelledby="category-title" onCancel={event => {
      if (pending) event.preventDefault();
    }}>
      <h2 id="category-title">Nueva categoría</h2>
      <label>Nombre de la categoría
        <input ref={input} form="" maxLength={100} autoComplete="off" placeholder="Ej. Accesorios de viaje"
          readOnly={pending} onChange={() => setError("")} onKeyDown={event => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              create();
            }
          }} />
      </label>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={s.actions}>
        <button type="button" className="text-link" disabled={pending} onClick={() => dialog.current?.close()}>Cancelar</button>
        <button type="button" className="btn primary" disabled={pending} onClick={create}>{pending ? "Creando…" : "Crear y seleccionar"}</button>
      </div>
    </dialog>
  </div>;
}

export function ProductCategory({ product, options, directStore }: {
  product: CatalogProductBaseline; options: string[]; directStore?: string;
}) {
  const [category, setCategory] = useState(product.category ?? "");
  const [state, action, pending] = useActionState(
    changeProductCategory.bind(null, directStore, product.sku, product.versionId, product.onHand), {},
  );
  const changed = category && category !== product.category;
  return <form action={directStore ? action : undefined} onSubmit={event => {
    if (!directStore || !changed) event.preventDefault();
  }}>
    <fieldset className={styles.form} disabled={pending}>
      <CategoryPicker options={options} value={category} onSelect={setCategory} />
      {state.error && <p role="alert" className={styles.error}>{state.error}</p>}
      {changed && <div className={s.actions}>
        <button type="button" className="text-link" onClick={() => setCategory(product.category ?? "")}>Deshacer</button>
        {directStore ? <button className="btn primary">{pending ? "Guardando…" : "Guardar categoría"}</button> :
          <Link className="btn primary" href={"/proveedores/tienda/solicitudes/nueva?" + new URLSearchParams({
            tipo: "SOL-02", sku: product.sku, categoria: category,
          })}>Continuar solicitud</Link>}
      </div>}
    </fieldset>
  </form>;
}

"use client";

import type { SupplierDossier } from "@ccraices/shared/suppliers";
import departments from "@ccraices/shared/colombia.json";
import { ArrowRight } from "lucide-react";
import { useActionState, useState } from "react";
import { saveSupplierDraft, submitSupplierRegistration } from "./actions";
import { type Section } from "./dossier-steps";
import styles from "../supplier.module.css";

export function DossierForm({ section, revision, sections }: {
  section: Section; revision: number; sections: Partial<SupplierDossier>;
}) {
  const [result, action, pending] = useActionState(saveSupplierDraft.bind(null, section, revision), {});
  const [values, setValues] = useState<Record<string, string>>(sections[section] ?? {});
  const field = (name: string) => ({
    name,
    value: values[name] ?? "",
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const { value } = event.target;
      setValues(previous => ({
        ...previous, [name]: value,
        ...(name === "departmentCode" && { municipalityCode: "" }),
      }));
    },
  });
  const department = departments.find(item => item.code === values.departmentCode);

  return <form action={action}>
    <fieldset className={styles.form} disabled={pending}>
      {section === "contact" && <>
        <label>Nombre de contacto<input {...field("contactName")} minLength={2} maxLength={100} autoComplete="name" required /></label>
        <label>Teléfono<input {...field("phone")} type="tel" minLength={7} maxLength={24} autoComplete="tel" required /></label>
        <label>Tipo de persona
          <select {...field("legalKind")} required>
            <option value="">Selecciona una opción</option>
            <option value="natural">Persona natural</option>
            <option value="juridica">Persona jurídica</option>
          </select>
        </label>
      </>}
      {section === "location" && <>
        <div className={styles.dossierRow}>
          <label>Departamento
            <select {...field("departmentCode")} required>
              <option value="">Selecciona</option>
              {departments.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}
            </select>
          </label>
          <label>Municipio
            <select {...field("municipalityCode")} disabled={!department} required>
              <option value="">Selecciona</option>
              {department?.municipalities.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}
            </select>
          </label>
        </div>
        <label>Dirección de operación<input {...field("address")} minLength={5} maxLength={160} autoComplete="street-address" required /></label>
        <label>Dirección del punto de despacho<input {...field("dispatchPoint")} minLength={5} maxLength={160} required /></label>
        <button type="button" className={`text-link ${styles.copyAddress}`} disabled={!values.address}
          onClick={() => setValues(previous => ({ ...previous, dispatchPoint: previous.address }))}>
          Usar la dirección de operación
        </button>
      </>}
      {section === "business" && <>
        <label>Nombre del emprendimiento
          <input {...field("businessName")} autoComplete="organization" minLength={2} maxLength={120} required />
        </label>
        <label>Descripción del oficio
          <textarea {...field("reason")} rows={3} minLength={10} maxLength={500} required
            placeholder="Cuéntanos qué elaboras y qué materiales utilizas." />
        </label>
        <label>Producto que propones<input {...field("product")} minLength={2} maxLength={120} required /></label>
        <label>Unidades que puedes preparar al mes
          <input {...field("monthlyCapacity")} inputMode="numeric" pattern="[1-9][0-9]{0,5}" maxLength={6} required />
        </label>
      </>}
      {result.error && <p role="alert" className={styles.error}>{result.error}</p>}
      <button className="btn primary" name="intent" value="continue">
        {pending ? "Guardando…" : "Guardar y continuar"} <ArrowRight aria-hidden />
      </button>
      <button type="submit" className={`text-link ${styles.saveDraft}`} name="intent" value="stay">Guardar borrador</button>
    </fieldset>
  </form>;
}

export function SubmitDossier({ id, revision }: { id: string; revision: number }) {
  const [result, action, pending] = useActionState(submitSupplierRegistration.bind(null, id, revision), {});
  return <form action={action}>
    <fieldset className={styles.confirmDossier} disabled={pending}>
      <label><input type="checkbox" name="confirmed" value="yes" required /> Confirmo que los datos de la postulación son correctos.</label>
      {result.error && <p role="alert" className={styles.error}>{result.error}</p>}
      <button className="btn primary">{pending ? "Radicando…" : "Radicar postulación"} <ArrowRight aria-hidden /></button>
    </fieldset>
  </form>;
}

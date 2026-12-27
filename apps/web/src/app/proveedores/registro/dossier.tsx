import type { SupplierDossier, SupplierRegistration } from "@ccraices/shared/suppliers";
import departments from "@ccraices/shared/colombia.json";
import { Check } from "lucide-react";
import { StoreLink as Link } from "../../store-link";
import { DossierForm, SubmitDossier } from "./dossier-form";
import { steps, stepUrl, type Step } from "./dossier-steps";
import styles from "../supplier.module.css";

const date = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });

export function DossierEditor({ application, draft, requestedStep }: {
  application: SupplierRegistration["application"];
  draft: SupplierRegistration["draft"];
  requestedStep?: string;
}) {
  // Only sections saved for this attempt count toward sending the new application.
  const saved = draft?.sections ?? {};
  const firstMissing = steps.find(({ key }) => key !== "review" && !saved[key])?.key ?? "review";
  const allowed = steps.slice(0, steps.findIndex(({ key }) => key === firstMissing) + 1);
  const current = allowed.find(({ key }) => key === requestedStep)?.key ?? firstMissing;
  const initial = { ...application?.dossier, ...saved };
  const canSend = draft && saved.contact && saved.location && saved.business;
  return <>
    <nav aria-label="Secciones de la postulación" className={styles.dossierNav}>
      {steps.map(({ key, title }) => !allowed.some(step => step.key === key) ? <span key={key}>{title}</span> : <Link href={stepUrl(key)} aria-current={current === key ? "step" : undefined} key={key}>
        {title}{key !== "review" && saved[key] && <Check aria-label="Guardada" />}
      </Link>)}
    </nav>
    <h1>{current === "review" ? "Revisa tu postulación" : steps.find(step => step.key === current)?.title}</h1>
    {application?.status === "declined" && <div className={styles.decision}>
      <strong>Observación de la revisión anterior</strong><p>{application.decision}</p>
    </div>}
    <p className={styles.draftNote} role="status">
      {draft ? <>Borrador guardado el <time dateTime={draft.updatedAt}>{date.format(new Date(draft.updatedAt))}</time></>
        : "Puedes guardar cada sección y continuar después."}
    </p>
    {current === "review" ? <>
      <DossierSummary sections={saved} editable />
      {canSend ? <SubmitDossier id={draft.id} revision={draft.revision} />
        : <Link className="btn primary" href={stepUrl(firstMissing)}>Completar datos pendientes</Link>}
    </> : <DossierForm key={current + ":" + (draft?.revision ?? 0)} section={current} revision={draft?.revision ?? 0} sections={initial} />}
  </>;
}

export function DossierSummary({ sections, editable = false }: { sections: Partial<SupplierDossier>; editable?: boolean }) {
  const { contact, location, business } = sections;
  const department = departments.find(item => item.code === location?.departmentCode);
  const municipality = department?.municipalities.find(item => item.code === location?.municipalityCode);
  const rows = {
    contact: contact && [
      ["Nombre", contact.contactName], ["Teléfono", contact.phone],
      ["Tipo de persona", contact.legalKind === "natural" ? "Persona natural" : "Persona jurídica"],
    ],
    location: location && [
      ["Municipio y departamento", [municipality?.name, department?.name].filter(Boolean).join(", ")],
      ["Operación", location.address], ["Despacho", location.dispatchPoint],
    ],
    business: business && [
      ["Emprendimiento", business.businessName], ["Oficio", business.reason], ["Producto", business.product],
      ["Unidades al mes", business.monthlyCapacity],
    ],
  };
  return <div className={styles.dossierSummary}>
    {steps.map(({ key, title }) => key === "review" ? null : <section key={key}>
      <header>
        <h2>{title}</h2>
        {editable && <Link href={stepUrl(key)} className="text-link">{rows[key] ? "Editar" : "Completar"}<span className="sr-only"> {title}</span></Link>}
      </header>
      {rows[key] ? <dl>
        {rows[key].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl> : <p>Pendiente</p>}
    </section>)}
  </div>;
}

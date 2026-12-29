import type { SupplierApplicationReview, SupplierDossier } from "@ccraices/shared/suppliers";
import departments from "@ccraices/shared/colombia.json";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronDown, ContactRound, MapPin, Store, ClipboardCheck } from "lucide-react";
import { panelRequest } from "../../../api";
import { centralPath } from "../../central/filters";
import { applicationUrl, date, readFilters, type ApplicationSearch } from "../filters";
import { ReviewForm } from "../review-form";
import { Documents } from "./documents";
import { OnboardingForm } from "./onboarding-form";
import { ActivationForm } from "./activation-form";
import { Contract } from "./contract";

export const metadata = { title: "Expediente" };
const outcome = { pending: "Pendiente", approved: "Aprobación preliminar", declined: "Rechazada" };

function Facts({ rows }: { rows: [string, string][] }) {
  return <dl className="facts">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

function Dossier({ dossier }: { dossier: SupplierDossier }) {
  const { contact, location, business } = dossier;
  const department = departments.find(item => item.code === location.departmentCode);
  const municipality = department?.municipalities.find(item => item.code === location.municipalityCode);
  return <>
    <section><h2><Store />Negocio</h2><Facts rows={[
      ["Producto", business.product], ["Unidades al mes", business.monthlyCapacity], ["Oficio", business.reason],
    ]} /></section>
    <section><h2><ContactRound />Contacto</h2><Facts rows={[
      ["Nombre", contact.contactName], ["Teléfono", contact.phone],
      ["Tipo de persona", contact.legalKind === "natural" ? "Persona natural" : "Persona jurídica"],
    ]} /></section>
    <section><h2><MapPin />Ubicación</h2><Facts rows={[
      ["Municipio y departamento", [municipality?.name, department?.name].filter(Boolean).join(", ")],
      ["Dirección de operación", location.address], ["Punto de despacho", location.dispatchPoint],
    ]} /></section>
  </>;
}

function Onboarding({ application }: { application: SupplierApplicationReview }) {
  const record = application.onboarding;
  if (!record && !application.permissions.includes("applications.onboard")) return null;
  return <section className="sheet decision" aria-labelledby="onboarding-title">
    <h2 id="onboarding-title"><Store />Alta de proveedor</h2>
    {record ? <>
      <p role="status">{record.store.isPublished ? "Tienda publicada" : "Tienda creada en borrador"}</p>
      <Facts rows={[["Tienda", record.store.name], ["Local", record.store.unitNumber],
        ["Titular del alta", application.applicantName], ["Fecha de alta", date.format(new Date(record.createdAt))]]} />
    </> : application.canOnboard ? <OnboardingForm id={application.id} applicant={application.applicantName} /> :
      <p className="muted">{application.ownApplication ? "Otra persona de Raíces debe dar de alta tu tienda."
        : !application.documentsReady ? "Valida los documentos obligatorios para habilitar el alta."
        : "El postulante debe vincular su cuenta de Google para acceder como titular."}</p>}
  </section>;
}

function StoreActivation({ application }: { application: SupplierApplicationReview }) {
  const record = application.onboarding;
  if (!record) return null;
  const { store, activation } = record;
  if (!activation && !application.permissions.includes("applications.activate")) return null;
  const contract = application.contracts[0];
  return <section className="sheet decision" aria-labelledby="activation-title">
    <h2 id="activation-title"><ClipboardCheck />Activación de tienda</h2>
    {activation ? <>
      <p role="status">Tienda activada</p>
      <Facts rows={[
        ["Fecha de activación", date.format(new Date(activation.date))],
        ...(activation.reviewer ? [["Activada por", activation.reviewer] as [string, string]] : []),
        ...(activation.contractVersion ? [["Versión del contrato", String(activation.contractVersion)] as [string, string]] : []),
        ...(activation.reference ? [["Referencia", activation.reference] as [string, string]] : []),
      ]} />
    </> : <>
      <Facts rows={[["Categoría", store.category], ["Descripción", store.description || "Sin descripción"]]} />
      {store.isPublished ? <p>La tienda ya está publicada.</p> :
        application.ownApplication ? <p>Otra persona de Raíces debe activar tu tienda.</p> :
        store.category === "Por definir" ? <p>El titular debe completar la categoría antes de publicar.</p> :
        contract?.state !== "formalized" ? <p>Registra la formalización del contrato antes de activar la tienda.</p> :
        <details className="activation-details">
          <summary>Revisar y activar tienda<ChevronDown /></summary>
          <p>Al confirmar, la tienda aparecerá en el catálogo público.</p>
          <ActivationForm key={store.profileRevision} id={application.id} revision={store.profileRevision} contractVersion={contract.version} />
        </details>}
    </>}
  </section>;
}

export default async function ApplicationDetail({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<ApplicationSearch>;
}) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const filters = readFilters(search);
  const back = search.desde === "central" ? centralPath : applicationUrl(filters);
  const result = await panelRequest<SupplierApplicationReview>("/applications/" + encodeURIComponent(id));
  if ("error" in result) {
    if (result.status === 404) notFound();
    return <><Link href={back}>Volver a la bandeja</Link><p role="alert">{result.error}</p></>;
  }
  const application = result.data;
  const docsFirst = filters.status === "documents";
  const documents = application.status === "approved" && application.permissions.includes("documents.read") && <Documents application={application} />;
  return <>
    <Link href={back} className="return"><ArrowLeft />Volver a la bandeja</Link>
    <header className="detail-heading">
      <div><h1>{application.businessName}</h1><span className="status" data-state={application.status}>{outcome[application.status]}</span></div>
      <p>{application.applicantName}<time dateTime={application.submittedAt}>Radicada el {date.format(new Date(application.submittedAt))}</time></p>
    </header>
    <div className="detail-grid">
      <div className="file">
        {docsFirst && documents}
        <div className="sheet dossier">
          {application.dossier ? <Dossier dossier={application.dossier} /> :
            <section><h2><Store />Oficio</h2><p>{application.businessActivity}</p></section>}
          <details><summary>Datos del radicado<ChevronDown /></summary><Facts rows={[
            ["Radicado", application.id], ["Cuenta", application.applicantName], ["Correo", application.applicantEmail],
            ["Enviado el", date.format(new Date(application.submittedAt))],
          ]} /></details>
        </div>
        {!docsFirst && documents}
        {application.status === "approved" && application.permissions.includes("contracts.read") && <Contract application={application} />}
      </div>
      <aside className="decision-stack">
        {application.status === "approved" && <Onboarding application={application} />}
        <StoreActivation application={application} />
        <section className="sheet decision">
          <h2><ClipboardCheck />{application.status === "pending" ? "Revisar postulación" : "Decisión registrada"}</h2>
          {application.status === "pending" ? application.ownApplication || !application.permissions.includes("applications.review") ? <p>Pendiente de revisión del equipo autorizado.</p>
            : <ReviewForm id={id} search={{ estado: filters.status, pagina: String(filters.page), q: filters.q, orden: filters.order, desde: search.desde }} /> : <>
              {search.guardada === "1" && <p role="status">Decisión guardada.</p>}
              <p>{application.decision || "La decisión anterior se registró sin motivo."}</p>
              {application.reviewedAt && <footer>{application.reviewedByName && <strong>{application.reviewedByName}</strong>}
                <time dateTime={application.reviewedAt}>{date.format(new Date(application.reviewedAt))}</time>
              </footer>}
            </>}
        </section>
      </aside>
    </div>
  </>;
}

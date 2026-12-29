import type { SupplierApplicationReview, SupplierContractVersion } from "@ccraices/shared/suppliers";
import { ChevronDown, FileText } from "lucide-react";
import { date } from "../filters";
import { ContractForm } from "./contract-form";

const status = {
  draft: "Borrador", returned: "Devuelto para corrección", reviewed: "Pendiente de aceptación",
  accepted: "Aceptación registrada", formalized: "Formalización de prueba registrada",
};

function Version({ version }: { version: SupplierContractVersion }) {
  return <>
    <p>Versión {version.version} · {date.format(new Date(version.createdAt))}{version.author && ` · ${version.author}`}</p>
    <details className="contract-preview">
      <summary>Leer borrador · versión {version.version}<ChevronDown /></summary>
      <div className="contract-text" role="region" aria-label={"Texto del contrato, versión " + version.version} tabIndex={0}>
        {version.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
      </div>
      <p className="contract-digest">Huella SHA-256 <code>{version.digest}</code></p>
    </details>
    {version.events.length > 0 && <ol className="contract-history">
      {version.events.map(event => <li key={event.action}>
        <strong>{event.action === "reviewed" ? "Revisión completada" : status[event.action]}</strong>
        <span>{date.format(new Date(event.date))}{event.actor && ` · ${event.actor}`}</span>
        {event.note && <p>{event.note}</p>}
      </li>)}
    </ol>}
  </>;
}

export function Contract({ application }: { application: SupplierApplicationReview }) {
  const [version, ...history] = application.contracts;
  const ready = application.documentsReady;
  const canManage = ready && !application.ownApplication && !application.onboarding?.activation;
  return <section className="sheet decision" aria-labelledby="contract-title">
    <h2 id="contract-title"><FileText />Contrato del proveedor</h2>
    <p className="muted">Borrador para demostración. Firma definitiva pendiente de aprobación.</p>
    {version && <>
      <p role="status">{status[version.state]}</p>
      <Version version={version} />
    </>}
    {!ready && <p>Valida los documentos obligatorios para preparar el contrato.</p>}
    {canManage && application.permissions.includes("contracts.draft") && (!version || version.state === "draft" || version.state === "returned") && <details key={`draft-${version?.version ?? 0}`}>
      <summary>{version ? "Preparar nueva versión" : "Preparar borrador"}<ChevronDown /></summary>
      <ContractForm id={application.id} version={version?.version ?? 0} action="draft"
        supplierName={version?.supplierName ?? application.dossier?.contact.contactName ?? application.applicantName}
        notificationAddress={version?.notificationAddress ?? application.dossier?.location.address} />
    </details>}
    {canManage && application.permissions.includes("contracts.review") && version?.state === "draft" && <details key={`review-${version.version}`}>
      <summary>Revisar el contrato<ChevronDown /></summary>
      <ContractForm id={application.id} version={version.version} action="review" />
    </details>}
    {canManage && application.permissions.includes("contracts.formalize") && version?.state === "accepted" && <details>
      <summary>Registrar formalización<ChevronDown /></summary>
      <ContractForm id={application.id} version={version.version} action="formalized" />
    </details>}
    {history.length > 0 && <details>
      <summary>Versiones anteriores ({history.length})<ChevronDown /></summary>
      {history.map(entry => <div key={entry.version}><Version version={entry} /></div>)}
    </details>}
  </section>;
}

import type { SupplierContractFile, SupplierContractVersion, SupplierRegistration } from "@ccraices/shared/suppliers";
import { redirect } from "next/navigation";
import { accountRequest } from "../../../account-api";
import { Back } from "../../tienda/catalog-ui";
import { applicationUrl } from "../dossier-steps";
import { AcceptanceForm } from "./acceptance-form";
import s from "./contract.module.css";

export const metadata = { title: "Contrato del proveedor | Raíces" };

const date = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });
const status = { reviewed: "Revisión completada", accepted: "Aceptación registrada", formalized: "Formalización de prueba registrada" };

function Version({ version }: { version: SupplierContractVersion }) {
  return <>
    <p>Versión {version.version} · {date.format(new Date(version.createdAt))}</p>
    <details className={s.preview}>
      <summary>Leer borrador · versión {version.version}</summary>
      <div className={s.text} role="region" aria-label={"Texto del contrato, versión " + version.version} tabIndex={0}>
        {version.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
      </div>
      <p className={s.digest}>Huella SHA-256 <code>{version.digest}</code></p>
    </details>
    <ol className={s.history}>
      {version.events.map(event => event.action !== "returned" && <li key={event.action}>
        <strong>{status[event.action]}</strong> <time dateTime={event.date}>{date.format(new Date(event.date))}</time>
      </li>)}
    </ol>
  </>;
}

export default async function SupplierContractPage() {
  const registration = await accountRequest<SupplierRegistration>("/supplier/registration");
  if ("error" in registration && registration.status === 401) redirect(applicationUrl);
  const application = "data" in registration ? registration.data.application : null;
  const contract = application?.status === "approved"
    ? await accountRequest<SupplierContractFile>("/supplier/registration/" + encodeURIComponent(application.id) + "/contract")
    : null;
  const [version, ...history] = contract && "data" in contract ? contract.data.versions : [];
  return <div className={s.page}>
    <Back href={applicationUrl}>Mi postulación</Back>
    <header>
      <h1>Mi contrato</h1>
      <p>Borrador para demostración. Firma definitiva pendiente de aprobación.</p>
    </header>
    <section className={s.sheet} aria-label="Contrato del proveedor">
      {"error" in registration ? <p role="alert">{registration.error}</p> : contract && "error" in contract ?
        <p role="alert">{contract.error}</p> : !version ? <p>El borrador estará disponible cuando Raíces complete la revisión.</p> : <>
          <Version version={version} />
          {application && contract && "data" in contract && version.state === "reviewed" &&
            <AcceptanceForm key={version.version} id={application.id} version={version.version} acceptance={contract.data.acceptance} />}
          {history.length > 0 && <details className={s.preview}>
            <summary>Versiones anteriores ({history.length})</summary>
            {history.map(entry => <div key={entry.version}><Version version={entry} /></div>)}
          </details>}
        </>}
    </section>
  </div>;
}

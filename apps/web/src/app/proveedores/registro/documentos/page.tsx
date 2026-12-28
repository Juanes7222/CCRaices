import type { SupplierDocumentVersion, SupplierRegistration } from "@ccraices/shared/suppliers";
import { redirect } from "next/navigation";
import { accountRequest } from "../../../account-api";
import { DocumentChecklist } from "../../../supplier-documents/checklist";
import s from "../../../supplier-documents/documents.module.css";
import { Back } from "../../tienda/catalog-ui";
import { applicationUrl } from "../dossier-steps";

export const metadata = { title: "Documentos del proveedor | Raíces" };

export default async function SupplierDocumentsPage() {
  const registration = await accountRequest<SupplierRegistration>("/supplier/registration");
  if ("error" in registration && registration.status === 401) redirect(applicationUrl);
  const application = "data" in registration ? registration.data.application : null;
  const documents = application?.status === "approved"
    ? await accountRequest<SupplierDocumentVersion[]>("/supplier/registration/" + encodeURIComponent(application.id) + "/documents")
    : null;
  return <div className={s.page}>
    <Back href={applicationUrl}>Mi postulación</Back>
    <header>
      <h1>Mis documentos</h1>
      {application?.status === "approved" && <p>{application.businessName}</p>}
    </header>
    <div className={s.section}>
      {"error" in registration ? <p role="alert">{registration.error}</p> :
        application?.status !== "approved" || !documents ? <p>Podrás cargar tus documentos cuando se apruebe tu postulación.</p> :
        "error" in documents ? <p role="alert">{documents.error}</p> :
        <DocumentChecklist applicationId={application.id} documents={documents.data} />}
    </div>
  </div>;
}

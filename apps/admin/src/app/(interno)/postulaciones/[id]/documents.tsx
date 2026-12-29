import type { SupplierApplicationReview, SupplierDocumentVersion } from "@ccraices/shared/suppliers";
import limits from "@ccraices/shared/supplier-documents.json";
import { previewQuery } from "@ccraices/shared/private-files";
import { ChevronDown, Download, Files } from "lucide-react";
import { date } from "../filters";
import { ReviewForm } from "../review-form";
import { DocumentPreview } from "./document-preview";

const documentStatus = { pending: "Por revisar", accepted: "Validado", correction: "Requiere corrección" };

function DocumentVersion({ applicationId, file, canReview = false }: {
  applicationId: string; file: SupplierDocumentVersion; canReview?: boolean;
}) {
  const href = `/documentos/${applicationId}/${file.id}`;
  return <div className="document-version">
    <div className="document-links">
      <DocumentPreview name={file.name} href={href + previewQuery}
        metadata={`Versión ${file.version}, ${Math.ceil(file.byteSize / 1024)} KB, ${date.format(new Date(file.uploadedAt))}`}>
        <p className="status" data-state={file.status} role="status">{documentStatus[file.status]}</p>
        {canReview && file.status === "pending" && <ReviewForm id={applicationId} documentId={file.id} />}
        {file.reason && <p className="correction">{file.reason}</p>}
      </DocumentPreview>
      <a className="document-download" href={href} download aria-label={`Descargar ${file.name}, versión ${file.version}`}>
        <Download aria-hidden /><span>Descargar</span>
      </a>
    </div>
    {file.reviewedAt && <small>Revisado el {date.format(new Date(file.reviewedAt))}</small>}
    {file.reason && <p className="correction">{file.reason}</p>}
  </div>;
}

export function Documents({ application }: { application: SupplierApplicationReview }) {
  const basic = limits.kinds.filter(kind => kind.required);
  const validated = basic.filter(kind => application.documents.find(file => file.kind === kind.id)?.status === "accepted").length;
  const canReview = !application.ownApplication && application.permissions.includes("documents.review");
  return <section className="sheet documents" aria-labelledby="documents-title">
    <header>
      <h2 id="documents-title"><Files />Documentos</h2>
      <p role="status">{validated} de {basic.length} documentos básicos validados</p>
      <progress aria-label="Documentos básicos validados" value={validated} max={basic.length} />
      {application.ownApplication && <p>Otra persona de Raíces debe revisar tus documentos.</p>}
    </header>
    <ul>
      {limits.kinds.map(({ id, label, required }) => {
        const [current, ...history] = application.documents.filter(file => file.kind === id);
        return <li key={id}>
          <header><h3>{label}{!required && <small> (si aplica)</small>}</h3>
            <span className="status" data-state={current?.status}>{current ? documentStatus[current.status] : "Sin archivo"}</span>
          </header>
          {current && <DocumentVersion key={current.id} applicationId={application.id} file={current} canReview={canReview} />}
          {history.length > 0 && <details>
            <summary>Versiones anteriores ({history.length})<ChevronDown /></summary>
            {history.map(file => <DocumentVersion key={file.id} applicationId={application.id} file={file} />)}
          </details>}
        </li>;
      })}
    </ul>
  </section>;
}

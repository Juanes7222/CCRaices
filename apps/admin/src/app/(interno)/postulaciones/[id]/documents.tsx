import type { SupplierApplicationReview, SupplierDocumentVersion } from "@ccraices/shared/suppliers";
import limits from "@ccraices/shared/supplier-documents.json";
import { ChevronDown, Download, FileText, Files } from "lucide-react";
import { date } from "../filters";
import { ReviewForm } from "../review-form";

const documentStatus = { pending: "Por revisar", accepted: "Validado", correction: "Requiere corrección" };

function DocumentVersion({ applicationId, file }: { applicationId: string; file: SupplierDocumentVersion }) {
  return <div className="document-version">
    <a href={`/documentos/${applicationId}/${file.id}`} download>
      <FileText />
      <span><strong>{file.name}</strong><small>Versión {file.version}, {Math.ceil(file.byteSize / 1024)} KB, {date.format(new Date(file.uploadedAt))}</small></span>
      <Download /><span className="sr-only">Descargar archivo</span>
    </a>
    {file.reviewedAt && <small>Revisado el {date.format(new Date(file.reviewedAt))}</small>}
    {file.reason && <p className="correction">{file.reason}</p>}
  </div>;
}

export function Documents({ application }: { application: SupplierApplicationReview }) {
  const basic = limits.kinds.filter(kind => kind.required);
  const validated = basic.filter(kind => application.documents.find(file => file.kind === kind.id)?.status === "accepted").length;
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
          {current && <DocumentVersion applicationId={application.id} file={current} />}
          {current?.status === "pending" && !application.ownApplication && <details key={current.id}>
            <summary>Revisar documento<ChevronDown /></summary>
            <ReviewForm id={application.id} documentId={current.id} />
          </details>}
          {history.length > 0 && <details>
            <summary>Versiones anteriores ({history.length})<ChevronDown /></summary>
            {history.map(file => <DocumentVersion key={file.id} applicationId={application.id} file={file} />)}
          </details>}
        </li>;
      })}
    </ul>
  </section>;
}

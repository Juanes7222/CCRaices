import type { SupplierDocumentVersion } from "@ccraices/shared/suppliers";
import limits from "@ccraices/shared/supplier-documents.json";
import { previewQuery } from "@ccraices/shared/private-files";
import { Download, FileText } from "lucide-react";
import { catalogDate } from "../proveedores/tienda/request-fields";
import { PrivateFilePreview } from "../media/private-file-preview";
import { UploadDocumentForm } from "./forms";
import s from "./documents.module.css";

const statusLabel = { pending: "En revisión", accepted: "Validado", correction: "Requiere corrección" };

function Version({ file, base, history = false }: { file: SupplierDocumentVersion; base: string; history?: boolean }) {
  const href = base + file.id;
  return <div className={s.version}>
    <div className={s.fileLinks}>
      <PrivateFilePreview href={href + previewQuery} name={file.name} version={file.version} />
      <a href={href} className={s.download} download aria-label={`Descargar ${file.name}, versión ${file.version}`}>
        <Download size={16} aria-hidden />Descargar
      </a>
    </div>
    <small>Versión {file.version}. <time dateTime={file.uploadedAt}>{catalogDate.format(new Date(file.uploadedAt))}</time></small>
    {history && <span className={s.status} data-state={file.status}>{statusLabel[file.status]}</span>}
    {file.reviewedAt && <small>Revisado el <time dateTime={file.reviewedAt}>{catalogDate.format(new Date(file.reviewedAt))}</time></small>}
    {file.reason && <p className={s.correction}><strong>Qué corregir</strong>{file.reason}</p>}
  </div>;
}

export function DocumentChecklist({ applicationId, documents }: {
  applicationId: string; documents: SupplierDocumentVersion[];
}) {
  const base = "/documentos-proveedor/propios/" + applicationId + "/";
  const groups = limits.kinds.map(kind => ({ ...kind, versions: documents.filter(file => file.kind === kind.id) }));
  const basic = groups.filter(kind => kind.required);
  const validated = basic.filter(kind => kind.versions[0]?.status === "accepted").length;
  return <section className={s.checklist} aria-label="Documentos del expediente">
    <p role="status" className={s.hint}>{validated} de {basic.length} documentos básicos validados</p>
    <p className={s.hint}>PDF, JPG o PNG de hasta 2 MB por archivo.</p>
    {groups.map(({ id, label, required, versions }) => {
      const [current, ...history] = versions;
      const canUpload = !current || current.status === "correction";
      return <article className={s.document} key={id} aria-labelledby={"document-" + id}>
        <header>
          <FileText aria-hidden size={20} />
          <h3 id={"document-" + id}>{label}{!required && <small>Si aplica</small>}</h3>
          <span className={s.status} data-state={current?.status}>{current ? statusLabel[current.status] : "Sin archivo"}</span>
        </header>
        {current && <Version file={current} base={base} />}
        {canUpload && <details key={current?.id ?? "new"} open={current?.status === "correction" || undefined}>
          <summary>{current ? "Reemplazar documento" : "Subir documento"}</summary>
          <UploadDocumentForm applicationId={applicationId} kind={id} replaces={current?.id} />
        </details>}
        {history.length > 0 && <details>
          <summary>Versiones anteriores ({history.length})</summary>
          <ul className={s.history}>{history.map(file => <li key={file.id}><Version file={file} base={base} history /></li>)}</ul>
        </details>}
      </article>;
    })}
  </section>;
}

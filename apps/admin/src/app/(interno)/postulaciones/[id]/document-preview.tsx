"use client";

import { FileText, ScanEye, X } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";

export function DocumentPreview({ name, metadata, href, children }: {
  name: string; metadata: string; href: string; children?: ReactNode;
}) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  function showPreview() {
    dialog.current?.showModal();
    setOpen(true);
  }

  return <>
    <button type="button" className="document-preview" onClick={showPreview} aria-haspopup="dialog">
      <FileText aria-hidden />
      <span><strong>{name}</strong><small>{metadata}</small></span>
      <span className="document-view">Ver <ScanEye aria-hidden /></span>
    </button>
    <dialog ref={dialog} className="document-dialog" aria-labelledby={titleId} onClose={() => setOpen(false)}>
      {open && <>
        <div className="document-dialog-heading">
          <div><h2 id={titleId}>{name}</h2><p>{metadata}</p></div>
          <button type="button" className="icon-button" aria-label="Cerrar vista previa" onClick={() => dialog.current?.close()} autoFocus>
            <X aria-hidden />
          </button>
        </div>
        <div className="document-dialog-body">
          <iframe src={href} title={`Vista previa de ${name}`} />
          {children && <div className="document-dialog-review">
            {children}
          </div>}
        </div>
      </>}
    </dialog>
  </>;
}

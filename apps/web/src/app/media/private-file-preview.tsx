"use client";

import { ScanEye, X } from "lucide-react";
import { privateDocumentType } from "@ccraices/shared/private-files";
import { useEffect, useId, useRef, useState } from "react";
import s from "./private-file-preview.module.css";

type PreviewProps = { href: string; name: string; version?: number; file?: never } |
  { file: File; href?: never; name?: never; version?: never };

export function PrivateFilePreview({ href, name, version, file }: PreviewProps) {
  const title = useId();
  const filename = file?.name ?? name!;
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  return <>
    <button type="button" className={s.trigger} aria-haspopup="dialog" disabled={!ready}
      aria-label={version === undefined ? filename : `${filename}, versión ${version}`} onClick={() => {
      dialog.current?.showModal();
      setOpen(true);
    }}>
      <ScanEye size={16} aria-hidden /><span>{filename}</span>
    </button>
    <dialog className={s.dialog} ref={dialog} aria-labelledby={title} onClose={() => setOpen(false)}>
      {open && <>
        <header className={s.heading}>
          <div><h2 id={title}>{filename}</h2>{version !== undefined && <small>Versión {version}</small>}</div>
          <button type="button" aria-label="Cerrar vista previa" onClick={() => dialog.current?.close()} autoFocus>
            <X size={20} aria-hidden />
          </button>
        </header>
        {file ? <LocalFileContent file={file} /> : <iframe className={s.frame} src={href} title={`Vista previa de ${filename}`} />}
      </>}
    </dialog>
  </>;
}

function LocalFileContent({ file }: { file: File }) {
  const [preview, setPreview] = useState<{ url: string; type: string } | null>();

  useEffect(() => {
    let active = true;
    let url: string | undefined;

    // Check the signature before creating a same-origin blob. The OS MIME type is just a hint.
    void file.slice(0, 8).arrayBuffer().then(signature => {
      if (!active) return;
      const type = privateDocumentType(file.name, new Uint8Array(signature));
      if (!type) {
        setPreview(null);
        return;
      }
      url = URL.createObjectURL(new Blob([file], { type }));
      setPreview({ url, type });
    }).catch(() => { if (active) setPreview(null); });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  if (!preview) return preview === null
    ? <p className={s.message} role="alert">No se pudo mostrar el archivo. Selecciona un PDF, JPG o PNG válido.</p>
    : <p className={s.message} role="status">Cargando vista previa…</p>;
  if (preview.type === "application/pdf") {
    return <iframe className={s.frame} src={preview.url} title={`Vista previa de ${file.name}`} />;
  }
  return <img className={s.image} src={preview.url} alt={`Vista previa de ${file.name}`} onError={() => setPreview(null)} />;
}

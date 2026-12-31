"use client";

import { useId, useState } from "react";
import limits from "@ccraices/shared/pqrs-attachments.json";
import { PrivateFilePreview } from "../media/private-file-preview";

export function PqrsAttachments({ files, onChange, label = "Adjuntar archivos" }: {
  files: File[];
  onChange: (files: File[]) => void;
  label?: string;
}) {
  const [error, setError] = useState("");
  const help = useId();

  function add(input: HTMLInputElement) {
    const selected = Array.from(input.files ?? []);
    input.value = "";
    if (!selected.length) return;
    if (files.length + selected.length > limits.maxFiles) {
      setError("Puedes adjuntar hasta dos archivos.");
      return;
    }
    if (selected.some(file => !file.size || file.size > limits.maxBytes)) {
      setError("Selecciona archivos de máximo 2 MB que no estén vacíos.");
      return;
    }
    if (selected.some(file => file.name.length > limits.maxNameLength
      || !limits.extensions.some(extension => file.name.toLowerCase().endsWith(extension)))) {
      setError("Elige archivos PDF, JPG o PNG con un nombre de hasta 120 caracteres.");
      return;
    }
    setError("");
    onChange([...files, ...selected]);
  }

  return <fieldset className="pqrs-attachments">
    <label className="pqrs-upload">{label}
      <input className="sr-only" type="file" multiple accept={limits.extensions.join(",")}
        aria-describedby={help} onChange={event => add(event.currentTarget)} />
    </label>
    <p id={help}>Opcional. Hasta dos PDF, JPG o PNG de 2 MB cada uno.</p>
    {error && <p role="alert" className="account-error">{error}</p>}
    {files.length > 0 && <ul>{files.map((file, index) => <li key={index}>
      <PrivateFilePreview file={file} />
      <button type="button" className="text-link" aria-label={"Quitar " + file.name}
        onClick={() => {
          onChange(files.filter((_, position) => position !== index));
          setError("");
        }}>Quitar</button>
    </li>)}</ul>}
  </fieldset>;
}

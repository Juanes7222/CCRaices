"use client";

import { Camera, Crop, ImagePlus, Store } from "lucide-react";
import limits from "@ccraices/shared/photo.json";
import { useEffect, useRef, useState, type ReactNode } from "react";
import s from "./photo-input.module.css";
import { PhotoCrop } from "./photo-crop";
import { frameStyle, type FramedPhoto } from "./photo-frame";

type Selection = { mode: "keep" | "restore" } | { mode: "replace"; file: File; url: string; crop?: FramedPhoto };

export function usePhoto(current?: string | null, original?: string | null, kind: "photo" | "logo" = "photo") {
  const [selection, setSelection] = useState<Selection>({ mode: "keep" });
  const [error, setError] = useState("");
  const url = selection.mode === "replace" ? selection.url : null;
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  function select(file: File) {
    if (!limits.mimeTypes.includes(file.type) || !file.size || file.size > (kind === "logo" ? limits.maxLogoBytes : limits.maxBytes)) {
      setError(kind === "logo" ? "Elige un logo JPG, PNG o WebP de hasta 512 KB." : "Elige una foto JPG, PNG o WebP de hasta 4 MB.");
      return false;
    }
    setError("");
    setSelection({ mode: "replace", file, url: URL.createObjectURL(file) });
    return true;
  }

  return {
    image: selection.mode === "restore" ? original : url ?? current,
    changed: selection.mode !== "keep", error, select,
    filename: selection.mode === "replace" ? selection.file.name : null,
    selectedUrl: url,
    crop: selection.mode === "replace" ? selection.crop : undefined,
    applyCrop(crop: FramedPhoto) {
      setSelection(current => current.mode === "replace" ? { ...current, crop } : current);
    },
    reset(mode: "keep" | "restore") { setSelection({ mode }); setError(""); },
    attach(data: FormData) {
      data.set(kind, selection.mode);
      if (selection.mode === "replace") {
        data.set(kind === "logo" ? "logoImage" : "image", selection.file);
        if (selection.crop) data.set("crop", JSON.stringify(selection.crop.frame));
      }
      return data;
    },
  };
}

export function PhotoInput({ photo, label, removable, restoreLabel = "Quitar foto", cropSquare = false, children }: {
  photo: ReturnType<typeof usePhoto>; label: string; removable: boolean; restoreLabel?: string; cropSquare?: boolean; children?: ReactNode;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const cropTrigger = useRef<HTMLButtonElement>(null);
  const [editing, setEditing] = useState(false);
  const cover = !!children;
  const Icon = cover ? Store : ImagePlus;
  return <section className={cover ? s.cover : s.product} aria-label={label}>
    <div className={s.preview}>
      {photo.image ? <img key={photo.image} src={photo.image} alt={"Vista previa de " + label.toLowerCase()}
        data-square={cropSquare || undefined} data-crop={!!photo.crop || undefined}
        style={photo.crop ? frameStyle(photo.crop) : undefined}
        data-changed={photo.changed || undefined} /> : <Icon aria-hidden />}
      {children}
    </div>
    <div className={s.controls}>
      <strong>{label}</strong>
      <p>JPG, PNG o WebP de hasta 4 MB.{cover && " Elige una foto horizontal."}</p>
      <input ref={picker} type="file" hidden accept={limits.mimeTypes.join(",")} aria-label={label}
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file && photo.select(file) && cropSquare) setEditing(true);
        }} />
      <div className={s.buttons}>
        <button type="button" onClick={() => picker.current?.click()}>
          <Camera aria-hidden />{photo.image ? "Cambiar foto" : "Subir foto"}
        </button>
        {cropSquare && photo.selectedUrl && <button type="button" ref={cropTrigger} onClick={() => setEditing(true)}>
          <Crop aria-hidden /> Ajustar encuadre
        </button>}
        {photo.changed ? <button type="button" onClick={() => photo.reset("keep")}>Deshacer</button> :
          removable && <button type="button" onClick={() => photo.reset("restore")}>{restoreLabel}</button>}
      </div>
      {photo.error && <p role="alert">{photo.error}</p>}
      {photo.filename && <small>{photo.filename}</small>}
    </div>
    {editing && photo.selectedUrl && <PhotoCrop source={photo.selectedUrl} initial={photo.crop} onApply={photo.applyCrop}
      onClose={() => {
        setEditing(false);
        cropTrigger.current?.focus();
      }} />}
  </section>;
}

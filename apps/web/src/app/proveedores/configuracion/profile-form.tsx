"use client";

import type { StoreProfileSettings } from "@ccraices/shared/suppliers";
import { ArrowUpRight, Camera, Check, Store } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { StoreLink } from "../../store-link";
import { storeImage } from "../../store-photo";
import supplier from "../supplier.module.css";
import { saveProfile } from "./actions";
import s from "./profile.module.css";

type Photo = { mode: "keep" | "restore" } | { mode: "replace"; file: File; url: string };

export function ProfileForm({ profile, saved }: { profile: StoreProfileSettings; saved: boolean }) {
  const [state, action, pending] = useActionState(saveProfile.bind(null, profile.slug, profile.revision), {});
  const [name, setName] = useState(profile.name);
  const [category, setCategory] = useState(profile.category);
  const [description, setDescription] = useState(profile.description ?? "");
  const [storyTitle, setStoryTitle] = useState(profile.storyTitle ?? "");
  const [storyText, setStoryText] = useState(profile.storyText ?? "");
  const [photo, setPhoto] = useState<Photo>({ mode: "keep" });
  const [fileError, setFileError] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const [photoTouched, setPhotoTouched] = useState(false);
  const image = photo.mode === "replace" ? photo.url : storeImage(photo.mode === "restore" ? profile.originalImage : profile.image);
  const objectUrl = photo.mode === "replace" ? photo.url : null;
  useEffect(() => () => { if (objectUrl) URL.revokeObjectURL(objectUrl); }, [objectUrl]);

  const changed = photo.mode !== "keep" || name !== profile.name || category !== profile.category ||
    description !== (profile.description ?? "") || storyTitle !== (profile.storyTitle ?? "") ||
    storyText !== (profile.storyText ?? "");

  return <form className={s.profile} action={data => {
    if (!changed) return;
    if (photo.mode === "replace") data.set("image", photo.file);
    action(data);
  }}>
    <fieldset disabled={pending} className={s.fields}>
      <legend className="sr-only">Perfil público</legend>
      <section className={s.imagePanel}>
        <div className={s.preview} aria-label="Vista previa de la portada">
          {image ? <img key={image} src={image} alt="" data-photo-preview={photoTouched || undefined} /> : <Store aria-hidden />}
          <div><small>Local {profile.unitNumber}</small><strong>{name.trim() || profile.name}</strong></div>
        </div>
        <div className={s.imageControls}>
          <h2>Foto de portada</h2>
          <p>JPG, PNG o WebP de hasta 4 MB. Elige una foto horizontal.</p>
          <input ref={picker} type="file" hidden accept="image/jpeg,image/png,image/webp" aria-label="Foto de portada"
            onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 4 * 1024 * 1024 || !file.size) {
                setFileError("Elige una foto JPG, PNG o WebP de hasta 4 MB.");
                return;
              }
              setFileError("");
              setPhotoTouched(true);
              setPhoto({ mode: "replace", file, url: URL.createObjectURL(file) });
            }} />
          <input type="hidden" name="photo" value={photo.mode} />
          <div className={s.photoActions}>
            <button type="button" className={s.photoButton} onClick={() => picker.current?.click()}>
              <Camera aria-hidden />{image ? "Cambiar foto" : "Subir foto"}
            </button>
            {photo.mode !== "keep" ? <button type="button" className="text-link" onClick={() => {
              setPhoto({ mode: "keep" });
              setFileError("");
            }}>Deshacer</button> : profile.customPhoto && <button type="button" className="text-link" onClick={() => {
              setPhotoTouched(true);
              setPhoto({ mode: "restore" });
              setFileError("");
            }}>{profile.originalImage ? "Usar foto original" : "Quitar foto"}</button>}
          </div>
          {fileError && <p role="alert" className={supplier.error}>{fileError}</p>}
          {photo.mode === "replace" && <small className={s.fileName}>{photo.file.name}</small>}
        </div>
      </section>
      <div className={s.details}>
        <section className={supplier.form}>
          <h2>Información pública</h2>
          <label>Nombre comercial<input name="name" required minLength={2} maxLength={160} value={name} onChange={e => setName(e.target.value)} /></label>
          <label>Actividad del negocio<input name="category" required minLength={2} maxLength={100} value={category} onChange={e => setCategory(e.target.value)} /></label>
          <label>Descripción breve<textarea name="description" rows={3} maxLength={500} value={description} onChange={e => setDescription(e.target.value)} /></label>
        </section>
        <details className={s.story}>
          <summary>Historia del negocio</summary>
          <div className={supplier.form}>
            <label>Título<input name="storyTitle" maxLength={160} value={storyTitle} onChange={e => setStoryTitle(e.target.value)} /></label>
            <label>Historia<textarea name="storyText" rows={5} maxLength={2000} value={storyText} onChange={e => setStoryText(e.target.value)} /></label>
          </div>
        </details>
      </div>
    </fieldset>
    {state.error && <p role="alert" className={supplier.error}>{state.error}</p>}
    <div className={s.footer}>
      <button type="submit" className="btn primary" disabled={!changed || pending}>{pending ? "Guardando…" : "Guardar cambios"}</button>
      {saved && !changed && !state.error && <p className={s.saved} role="status"><Check aria-hidden />Cambios publicados</p>}
      <StoreLink href={"/tiendas/" + profile.slug} className="text-link">Ver tienda pública <ArrowUpRight aria-hidden /></StoreLink>
    </div>
  </form>;
}

"use client";

import type { StoreProfileSettings } from "@ccraices/shared/suppliers";
import { ArrowUpRight, Check } from "lucide-react";
import { useActionState, useState } from "react";
import { StoreLink } from "../../store-link";
import { storeImage } from "../../media/photo-path";
import { PhotoInput, usePhoto } from "../../media/photo-input";
import supplier from "../supplier.module.css";
import { saveProfile } from "./actions";
import s from "./profile.module.css";

export function ProfileForm({ profile, saved }: { profile: StoreProfileSettings; saved: boolean }) {
  const [state, action, pending] = useActionState(saveProfile.bind(null, profile.slug, profile.revision), {});
  const [name, setName] = useState(profile.name);
  const [category, setCategory] = useState(profile.category);
  const [description, setDescription] = useState(profile.description ?? "");
  const [storyTitle, setStoryTitle] = useState(profile.storyTitle ?? "");
  const [storyText, setStoryText] = useState(profile.storyText ?? "");
  const photo = usePhoto(storeImage(profile.image), storeImage(profile.originalImage));

  const changed = photo.changed || name !== profile.name || category !== profile.category ||
    description !== (profile.description ?? "") || storyTitle !== (profile.storyTitle ?? "") ||
    storyText !== (profile.storyText ?? "");

  return <form className={s.profile} action={data => {
    if (!changed) return;
    action(photo.attach(data));
  }}>
    <fieldset disabled={pending} className={s.fields}>
      <legend className="sr-only">Perfil público</legend>
      <PhotoInput photo={photo} label="Foto de portada" removable={profile.customPhoto}
        restoreLabel={profile.originalImage ? "Usar foto original" : "Quitar foto"}>
        <div><small>Local {profile.unitNumber}</small><strong>{name.trim() || profile.name}</strong></div>
      </PhotoInput>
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

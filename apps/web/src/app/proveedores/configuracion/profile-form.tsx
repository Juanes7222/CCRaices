"use client";

import type { StoreProfileSettings } from "@ccraices/shared/suppliers";
import { ArrowUpRight, ArrowDown, ArrowRight, Check, ImagePlus, Ban } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import { StoreBanner, WorkshopStamp, stampLabels, workshopColors } from "../../workshop";
import limits from "@ccraices/shared/photo.json";
import { StoreLink } from "../../store-link";
import { storeImage } from "../../media/photo-path";
import { PhotoInput, usePhoto } from "../../media/photo-input";
import supplier from "../supplier.module.css";
import { saveProfile } from "./actions";
import s from "./profile.module.css";

function privateImage(key: string | null) {
  return storeImage(key)?.replace("/media/tiendas/", "/media/perfil/") ?? null;
}

function ColorField({ label, name, value, fallback, update }: {
  label: string; name: string; value: string | null; fallback?: string; update: (color: string | null) => void;
}) {
  return <div className={s.colorField}>
    <label>
      <input type="color" value={value ?? fallback} aria-label={label} onChange={e => update(e.target.value)} />
      <span>{label}<small>{value?.toUpperCase() ?? "Automático"}</small></span>
    </label>
    {fallback && value && <button type="button" onClick={() => update(null)} aria-label={"Restablecer " + label.toLowerCase()}>Auto</button>}
    <input type="hidden" name={name} value={value ?? ""} />
  </div>;
}

export function ProfileForm({ profile, saved }: { profile: StoreProfileSettings; saved: boolean }) {
  const [state, action, pending] = useActionState(saveProfile.bind(null, profile.slug, profile.revision), {});
  const [name, setName] = useState(profile.name);
  const [category, setCategory] = useState(profile.category);
  const [description, setDescription] = useState(profile.description ?? "");
  const [storyTitle, setStoryTitle] = useState(profile.storyTitle ?? "");
  const [storyText, setStoryText] = useState(profile.storyText ?? "");
  const photo = usePhoto(privateImage(profile.image), storeImage(profile.originalImage));
  const logo = usePhoto(privateImage(profile.logo), null, "logo");
  const logoInput = useRef<HTMLInputElement>(null);
  const [stamp, setStamp] = useState(profile.stamp);
  const [themeColor, setThemeColor] = useState(profile.themeColor);
  const [coverColor, setCoverColor] = useState(profile.coverColor);
  const [stampColor, setStampColor] = useState(profile.stampColor);
  const [focusX, setFocusX] = useState(profile.focusX);
  const [focusY, setFocusY] = useState(profile.focusY);
  const shop = {
    name: name.trim() || profile.name, unit: profile.unitNumber, category: category.trim() || profile.category,
    image: photo.image ?? null, logo: logo.image ?? null, stamp, themeColor, coverColor, stampColor, focusX, focusY,
  };
  const colors = workshopColors(shop);
  const designChanged = stamp !== profile.stamp || themeColor !== profile.themeColor ||
    coverColor !== profile.coverColor || stampColor !== profile.stampColor || logo.changed ||
    focusX !== profile.focusX || focusY !== profile.focusY;
  function restoreDesign() {
    setStamp(profile.stamp);
    setThemeColor(profile.themeColor);
    setCoverColor(profile.coverColor);
    setStampColor(profile.stampColor);
    setFocusX(profile.focusX);
    setFocusY(profile.focusY);
    logo.reset("keep");
    photo.reset("keep");
  }

  const changed = designChanged || photo.changed || name !== profile.name || category !== profile.category ||
    description !== (profile.description ?? "") || storyTitle !== (profile.storyTitle ?? "") ||
    storyText !== (profile.storyText ?? "");

  return <form className={s.profile} action={data => {
    if (!changed) return;
    action(logo.attach(photo.attach(data)));
  }}>
    <fieldset disabled={pending} className={s.fields}>
      <legend className="sr-only">Perfil público</legend>
      <div className={s.previewColumn}>
        <h2 id="vista-portada">Vista previa de la portada</h2>
        <div className={s.sample} style={colors}>
          <StoreBanner shop={shop} preview links={<>
            {storyText.trim() && <span>Nuestra historia <ArrowDown /></span>}
            <span>Atención al cliente <ArrowRight /></span>
          </>} />
        </div>
        <PhotoInput photo={photo} label="Foto de portada" removable={profile.customPhoto}
          restoreLabel={profile.originalImage ? "Usar foto original" : "Quitar foto"} />
        {photo.image && <div className={s.position}>
          <label>Horizontal<input type="range" name="focusX" value={focusX} min="0" max="100" onChange={e => setFocusX(e.target.valueAsNumber)} /></label>
          <label>Vertical<input type="range" name="focusY" value={focusY} min="0" max="100" onChange={e => setFocusY(e.target.valueAsNumber)} /></label>
        </div>}
        {!photo.image && <><input type="hidden" name="focusX" value={focusX} /><input type="hidden" name="focusY" value={focusY} /></>}
        <small>El encuadre se adapta al espacio disponible en cada pantalla.</small>
      </div>
      <div className={s.details}>
        <section className={s.identity}>
          <h2>Colores de la tienda</h2>
          <div className={s.colors}>
            <ColorField name="themeColor" label="Principal" value={themeColor} update={color => setThemeColor(color ?? "#583524")} />
            <ColorField name="coverColor" label="Fondo" value={coverColor} fallback={colors["--cover-paper"]} update={setCoverColor} />
            <ColorField name="stampColor" label="Sello" value={stampColor} fallback={colors["--stamp-ink"]} update={setStampColor} />
          </div>
          <small>El color principal también se usa en los productos. Ajustamos el contraste para facilitar la lectura.</small>
          <fieldset className={s.stamps}>
            <legend>Sello de la tienda</legend>
            <div className={s.choices} style={colors}>
              {Object.entries(stampLabels).map(([key, label]) => <label key={key}>
                <input type="radio" name="stamp" value={key} checked={stamp === key} onChange={() => setStamp(key)} />
                {key === "none" ? <Ban aria-hidden /> : <WorkshopStamp shop={{ ...shop, stamp: key }} />}
                {label}
              </label>)}
            </div>
          </fieldset>
          <div className={s.logo}>
            {logo.image && <label>
              <input type="radio" name="stamp" value="logo" checked={stamp === "logo"} onChange={() => setStamp("logo")} />
              <img src={logo.image} alt="" />Mi logo
            </label>}
            <input ref={logoInput} type="file" hidden accept={limits.mimeTypes.join(",")} aria-label="Logo propio" onChange={e => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file && logo.select(file)) setStamp("logo");
            }} />
            <button type="button" onClick={() => logoInput.current?.click()}><ImagePlus aria-hidden />{logo.image ? "Cambiar logo" : "Subir mi logo"}</button>
            {logo.image && <button type="button" onClick={() => {
              logo.reset(profile.logo ? "restore" : "keep");
              if (stamp === "logo") setStamp("initial");
            }}>Quitar logo</button>}
          </div>
          <small>Usa un logo cuadrado en JPG, PNG o WebP de hasta 512 KB.</small>
          {logo.error && <p role="alert" className={supplier.error}>{logo.error}</p>}
          {(designChanged || photo.changed) && <div className={s.designActions}>
            <a className="text-link" href="#vista-portada">Ver vista previa</a>
            <button className="text-link" type="button" onClick={restoreDesign}>Deshacer cambios de diseño</button>
          </div>}
        </section>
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
      {saved && !changed && !state.error && <p className={s.saved} role="status"><Check aria-hidden />{profile.isPublished ? "Cambios publicados" : "Cambios guardados"}</p>}
      {profile.isPublished && <StoreLink href={"/tiendas/" + profile.slug} className="text-link">Ver tienda pública <ArrowUpRight aria-hidden /></StoreLink>}
    </div>
  </form>;
}

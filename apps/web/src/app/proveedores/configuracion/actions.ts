"use server";

import { revalidatePath } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { adminRequest } from "../../administracion/catalogo/access";
import { photoData } from "../../media/photo-data";
import limits from "@ccraices/shared/photo.json";

type State = { error?: string };

export async function saveProfile(slug: string, revision: number, _: State, form: FormData): Promise<State> {
  const fields = Object.fromEntries(["name", "category", "description", "storyTitle", "storyText"]
    .map(field => [field, form.get(field)]));
  const upload = photoData(form, "profile", {
    ...fields, slug, revision, stamp: form.get("stamp"), themeColor: form.get("themeColor"),
    stampColor: form.get("stampColor") || null, coverColor: form.get("coverColor") || null,
    focusX: Number(form.get("focusX")), focusY: Number(form.get("focusY")), logo: form.get("logo"),
  });
  if ("error" in upload) return { error: upload.error };
  if (form.get("logo") === "replace") {
    const file = form.get("logoImage");
    if (!(file instanceof File) || !file.size || file.size > limits.maxLogoBytes) return { error: "Selecciona un logo de hasta 512 KB." };
    upload.data.set("logo", file, "logo");
  }
  const result = await adminRequest<{ slug: string }>("/store-profile", upload.data);
  if ("error" in result) return { error: result.error };
  revalidatePath("/proveedores", "layout");
  revalidatePath("/administracion/catalogo", "layout");
  revalidatePath("/tiendas/" + result.data.slug);
  revalidatePath("/tiendas");
  revalidatePath("/catalogo");
  revalidatePath("/productos/[sku]", "page");
  revalidatePath("/");
  redirect("/proveedores/configuracion?guardado=1", RedirectType.replace);
}

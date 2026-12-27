"use server";

import { revalidatePath } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { adminRequest } from "../../administracion/catalogo/access";
import { photoData } from "../../media/photo-data";

type State = { error?: string };

export async function saveProfile(slug: string, revision: number, _: State, form: FormData): Promise<State> {
  const fields = Object.fromEntries(["name", "category", "description", "storyTitle", "storyText"]
    .map(field => [field, form.get(field)]));
  const upload = photoData(form, "profile", { ...fields, slug, revision });
  if ("error" in upload) return { error: upload.error };
  const result = await adminRequest<{ slug: string }>("/store-profile", upload.data);
  if ("error" in result) return { error: result.error };
  revalidatePath("/proveedores", "layout");
  revalidatePath("/administracion/catalogo", "layout");
  revalidatePath("/tiendas/" + result.data.slug);
  revalidatePath("/tiendas");
  revalidatePath("/");
  redirect("/proveedores/configuracion?guardado=1", RedirectType.replace);
}

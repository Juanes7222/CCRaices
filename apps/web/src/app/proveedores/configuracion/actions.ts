"use server";

import { revalidatePath } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { adminRequest } from "../../administracion/catalogo/access";

type State = { error?: string };

export async function saveProfile(slug: string, revision: number, _: State, form: FormData): Promise<State> {
  const data = new FormData();
  const fields = Object.fromEntries(["name", "category", "description", "storyTitle", "storyText", "photo"]
    .map(field => [field, form.get(field)]));
  data.set("profile", JSON.stringify({ ...fields, slug, revision }));
  const file = form.get("image");
  if (file instanceof File && file.size) {
    if (file.size > 4 * 1024 * 1024) return { error: "La foto puede pesar hasta 4 MB." };
    data.set("photo", file);
  }
  const result = await adminRequest<{ slug: string }>("/store-profile", data);
  if ("error" in result) return { error: result.error };
  revalidatePath("/proveedores", "layout");
  revalidatePath("/administracion/catalogo", "layout");
  revalidatePath("/tiendas/" + result.data.slug);
  revalidatePath("/tiendas");
  revalidatePath("/");
  redirect("/proveedores/configuracion?guardado=1", RedirectType.replace);
}

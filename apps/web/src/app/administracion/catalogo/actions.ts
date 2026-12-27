"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { adminRequest, catalogAdminPath as root } from "./access";

type State = { error?: string; saved?: boolean };

export async function decideRequest(id: string, _: State, form: FormData): Promise<State> {
  const action = form.get("decision");
  if (action === "publish" && form.get("confirmed") !== "yes") return { error: "Confirma la publicación del cambio." };
  const path = "/requests/" + encodeURIComponent(id);
  const result = await adminRequest(path, { action, reason: form.get("reason") || undefined });
  if ("error" in result) return { error: result.error };
  revalidatePath(root);
  revalidatePath("/proveedores/tienda", "page");
  revalidatePath(root + "/" + encodeURIComponent(id));
  return { saved: true };
}

export async function editCatalogCopy(store: string, sku: string, versionId: string, _: State, form: FormData): Promise<State> {
  const path = "/stores/" + encodeURIComponent(store) + "/products/" + encodeURIComponent(sku);
  const result = await adminRequest(path, { versionId, name: form.get("name"), description: form.get("description") });
  if ("error" in result) return { error: result.error };
  revalidatePath("/proveedores/tienda");
  if (form.get("origin") === "supplier") {
    const filters = new URLSearchParams(String(form.get("filters") ?? ""));
    const query = new URLSearchParams({ sku, guardado: "1" });
    for (const key of ["buscar", "stock"]) {
      const value = filters.get(key);
      if (value) query.set(key, value.slice(0, 100));
    }
    redirect("/proveedores/tienda/producto?" + query);
  }
  redirect(root + "/editar?" + new URLSearchParams({ tienda: store, sku, guardado: "1" }));
}

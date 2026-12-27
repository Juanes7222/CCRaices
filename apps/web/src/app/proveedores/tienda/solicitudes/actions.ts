"use server";

import type { CatalogRequestKind } from "@ccraices/shared/supplier-catalog";
import { revalidatePath } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { adminRequest } from "../../../administracion/catalogo/access";
import { accountRequest } from "../../../account-api";
import { photoData } from "../../../media/photo-data";
import { nextIncomplete, proposalSteps } from "./steps";
import { productError } from "./product-fields";
import { fieldNames, isKind } from "../request-fields";

const root = "/proveedores/tienda/solicitudes";
type State = { error?: string };

export async function createProductCategory(name: string) {
  return accountRequest<{ name: string; created: boolean }>("/supplier/catalog/categories", {
    method: "POST", body: { name },
  });
}

async function applyChange(store: string, body: unknown): Promise<State> {
  const result = await adminRequest<{ sku: string; retired: boolean }>("/stores/" + encodeURIComponent(store) + "/changes", body);
  if ("error" in result) return { error: result.error };
  revalidatePath("/proveedores", "layout");
  revalidatePath("/administracion/catalogo");
  revalidatePath("/tiendas/" + store);
  revalidatePath("/productos/" + result.data.sku);
  redirect(result.data.retired ? "/proveedores/tienda?retirado=1" :
    "/proveedores/tienda/producto?" + new URLSearchParams({ sku: result.data.sku, guardado: "1" }), RedirectType.replace);
}

export async function changeProductCategory(
  store: string | undefined, sku: string, versionId: string, onHand: number, _: State, form: FormData,
): Promise<State> {
  const category = form.get("category");
  if (!store || !category) return { error: "Selecciona una categoría de tu tienda." };
  return applyChange(store, { sku, versionId, onHand, change: { kind: "SOL-02", values: { category } } });
}

export async function applySavedChange(store: string, draftId: string, revision: number, kind: CatalogRequestKind, _: State, form: FormData) {
  if (kind === "SOL-13" && form.get("confirmed") !== "yes") return { error: "Confirma el retiro del producto." };
  return applyChange(store, { draftId, revision });
}

export async function saveCatalogRequest(
  context: { id: string; kind: CatalogRequestKind; sku?: string; revision: number; listQuery?: string; directStore?: string; versionId?: string; onHand?: number },
  _: State, form: FormData,
): Promise<State> {
  const { id, kind, sku, revision } = context;
  if (!isKind(kind)) return { error: "Elige un trámite válido." };
  const values = Object.fromEntries(fieldNames[kind].map(name => [name, String(form.get(name) ?? "").trim()]));
  const steps = proposalSteps(kind, !!context.directStore);
  if (context.directStore && revision === 0 && kind !== "SOL-01") {
    if (kind === "SOL-13" && form.get("confirmed") !== "yes") return { error: "Confirma el retiro del producto." };
    delete values.reason;
    const payload = {
      change: { kind, values }, sku, versionId: context.versionId, onHand: context.onHand,
    };
    if (kind !== "SOL-02" || form.get("photo") !== "replace") return applyChange(context.directStore, payload);
    const upload = photoData(form, "payload", payload);
    return "error" in upload ? { error: upload.error } : applyChange(context.directStore, upload.data);
  }
  const intent = form.get("intent");
  const step = Number(form.get("step"));
  if (!Number.isInteger(step) || !steps[step]) return { error: "Revisa el paso actual." };
  if (intent !== "back" && intent !== "save") {
    for (const key of steps[step].fields) {
      const error = kind === "SOL-01" ? productError(key, values) : !values[key] && "Completa los campos de este paso.";
      if (error) return { error };
    }
  }
  const payload = { id, sku, revision, proposal: { kind, values } };
  const upload = kind === "SOL-01" || kind === "SOL-02" ? photoData(form, "payload", payload) : { data: payload };
  if ("error" in upload) return { error: upload.error };
  const result = await accountRequest<{ id: string }>("/supplier/catalog/requests", {
    method: "POST", body: upload.data,
  });
  if ("error" in result) return { error: result.error };
  const detail = root + "/" + result.data.id;
  revalidatePath("/proveedores", "layout");
  const missing = nextIncomplete(steps, values);
  const target = intent === "save" ? step : intent === "back" ? step - 1 : missing;
  const query = new URLSearchParams(context.listQuery);
  if (steps[target]) {
    query.set("editar", "1");
    query.set("paso", String(target));
    query.set("guardado", "1");
  }
  redirect(detail + (query.size ? "?" + query : ""), RedirectType.replace);
}

export async function submitCatalogRequest(id: string, revision: number, _: State, form: FormData): Promise<State> {
  if (form.get("confirmed") !== "yes") return { error: "Confirma la propuesta antes de radicar." };
  const result = await accountRequest("/supplier/catalog/requests/" + encodeURIComponent(id) + "/submit", {
    method: "POST", body: { revision },
  });
  if ("error" in result) return { error: result.error };
  revalidatePath("/proveedores", "layout");
  redirect(root + "/" + encodeURIComponent(id) + "?radicada=1", RedirectType.replace);
}

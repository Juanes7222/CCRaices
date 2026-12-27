"use server";

import type { CatalogRequestKind } from "@ccraices/shared/supplier-catalog";
import { revalidatePath } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { adminRequest } from "../../../administracion/catalogo/access";
import { accountRequest } from "../../../account-api";
import { nextIncomplete, proposalSteps } from "./steps";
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
    return applyChange(context.directStore, {
      change: { kind, values }, sku, versionId: context.versionId, onHand: context.onHand,
    });
  }
  const intent = form.get("intent");
  const step = Number(form.get("step"));
  if (!Number.isInteger(step) || !steps[step]) return { error: "Revisa el paso actual." };
  if (intent !== "back" && intent !== "save") {
    if (steps[step].fields.some(key => !values[key])) return { error: "Completa los campos de este paso." };
    if (steps[step].fields.includes("variants")) {
      const names = values.variants.split(",").map(text => text.trim().toLocaleLowerCase("es"));
      if (names.length > 15 || new Set(names).size !== names.length || names.some(name => name.length < 2 || name.length > 80)) {
        return { error: "Escribe hasta 15 variantes distintas, de 2 a 80 caracteres cada una." };
      }
    }
    if (steps[step].fields.includes("weightKg")) {
      if (["weightKg", "packedWeightKg", "lengthCm", "widthCm", "heightCm"].some(key => !(Number(values[key]) > 0))) {
        return { error: "Los pesos y las medidas deben ser mayores que cero." };
      }
      if (Number(values.packedWeightKg) < Number(values.weightKg)) return { error: "El peso con empaque debe incluir el peso del producto." };
    }
  }
  const result = await accountRequest<{ id: string }>("/supplier/catalog/requests", {
    method: "POST", body: { id, sku, revision, proposal: { kind, values } },
  });
  if ("error" in result) return { error: result.error };
  const detail = root + "/" + result.data.id;
  revalidatePath("/proveedores", "layout");
  const missing = nextIncomplete(steps, values);
  const target = intent === "save" ? step : intent === "back" ? step - 1 : intent === "next" ? step + 1 : missing;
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

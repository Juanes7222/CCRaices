"use server";

import { randomUUID } from "node:crypto";
import type { FulfillmentStage } from "@ccraices/shared/orders";
import limits from "@ccraices/shared/supplier-documents.json";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { accountRequest } from "../../account-api";

type ShipmentState = { error?: string; saved?: boolean };
type ShipmentUpdateState = ShipmentState & { requestId: string; note?: string };

function revalidateTracking(path: string) {
  revalidatePath("/proveedores/pedidos/" + path);
  revalidatePath("/mis-pedidos");
  revalidatePath("/mis-pedidos/" + path);
  revalidatePath("/mi-cuenta");
  revalidatePath("/mi-cuenta/notificaciones");
}

export async function postShipmentUpdate(id: string, state: ShipmentUpdateState, form: FormData): Promise<ShipmentUpdateState> {
  const path = encodeURIComponent(id);
  const note = String(form.get("note") ?? "");
  const result = await accountRequest("/supplier/orders/" + path + "/shipment-updates", {
    method: "POST", body: { requestId: state.requestId, note },
  });
  if ("error" in result) {
    if (result.status === 401) redirect("/proveedores/registro?modo=ingreso");
    return { requestId: state.requestId, note, error: result.error };
  }
  revalidateTracking(path);
  return { requestId: randomUUID(), saved: true };
}

export async function saveShipmentRecords(id: string, _: ShipmentState, form: FormData): Promise<ShipmentState> {
  const body = new FormData();
  const amount = String(form.get("actualCostCop") ?? "").trim();
  if (amount) body.set("actualCostCop", amount);
  for (const field of ["receipt", "evidence"]) {
    const file = form.get(field);
    // Empty file inputs can arrive as zero-byte placeholders in a server action.
    if (!(file instanceof File) || !file.size) continue;
    if (file.size > limits.maxBytes) return { error: "Cada archivo puede pesar hasta 2 MB." };
    body.set(field, file);
    body.set(field + "Name", file.name);
  }
  if ([...body.keys()].length === 0) return { error: "Ingresa el costo real o adjunta un archivo." };

  const path = encodeURIComponent(id);
  const result = await accountRequest("/supplier/orders/" + path + "/shipment-records", { method: "POST", body });
  if ("error" in result) {
    if (result.status === 401) redirect("/proveedores/registro?modo=ingreso");
    return { error: result.error };
  }
  revalidatePath("/proveedores/pedidos/" + path);
  return { saved: true };
}

export async function advanceFulfillment(
  id: string, requestId: string, stage: FulfillmentStage, _: { error?: string }, form: FormData,
): Promise<{ error?: string }> {
  const path = encodeURIComponent(id);
  const result = await accountRequest("/supplier/orders/" + path + "/fulfillment", {
    method: "POST",
    body: stage === "shipped" ? {
      stage, requestId, trackingNumber: form.get("trackingNumber"), trackingUrl: form.get("trackingUrl"),
    } : { stage, requestId },
  });
  if ("error" in result) {
    if (result.status === 401) redirect("/proveedores/registro?modo=ingreso");
    return { error: result.error };
  }
  revalidatePath("/proveedores");
  revalidatePath("/proveedores/pedidos");
  revalidateTracking(path);
  return {};
}

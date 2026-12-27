"use server";

import type { FulfillmentStage } from "@ccraices/shared/orders";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { accountRequest } from "../../account-api";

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
  revalidatePath("/proveedores/pedidos/" + path);
  return {};
}

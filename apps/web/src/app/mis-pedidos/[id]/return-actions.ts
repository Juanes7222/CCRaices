"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { readCustomer } from "../../account-api";
import { filePqrs } from "../../atencion-al-cliente/actions";

type ReturnState = { reference?: string; error?: string };
const target = z.strictObject({ orderId: z.uuid(), orderLineId: z.uuid() });

export async function fileOrderReturn(orderId: string, requestKey: string, _: ReturnState, form: FormData): Promise<ReturnState> {
  const selected = target.safeParse({ orderId, orderLineId: form.get("orderLineId") });
  if (!selected.success) return { error: "Elige un producto de ese pedido." };
  const customer = await readCustomer();
  if ("error" in customer) {
    if (customer.status === 401) redirect("/mi-cuenta?siguiente=pedidos");
    return { error: customer.error };
  }

  const submission = new FormData();
  submission.set("requestKey", requestKey);
  submission.set("orderId", selected.data.orderId);
  submission.set("orderLineId", selected.data.orderLineId);
  submission.set("kind", "return");
  submission.set("subject", "Solicitud de devolución");
  submission.set("name", customer.data.name);
  submission.set("email", customer.data.email);
  for (const field of ["description", "acceptedDemoConditions"]) {
    const value = form.get(field);
    if (typeof value === "string") submission.set(field, value);
  }
  for (const file of form.getAll("attachments")) submission.append("attachments", file);

  const result = await filePqrs({}, submission);
  if (!result.data) return { error: result.error ?? "No pudimos radicar la devolución." };
  revalidatePath("/mis-pedidos/" + encodeURIComponent(orderId));
  return { reference: result.data.reference };
}

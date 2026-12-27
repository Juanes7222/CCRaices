"use server";

import type { PqrsReceipt, PqrsSummary } from "@ccraices/shared/pqrs";
import { accountRequest } from "../account-api";

export type Result<T> = { data?: T; error?: string };

export async function filePqrs(_state: Result<PqrsReceipt>, form: FormData): Promise<Result<PqrsReceipt>> {
  const result = await accountRequest<PqrsReceipt>("/support/cases", {
    method: "POST",
    anonymous: "optional",
    body: {
      requestKey: form.get("requestKey"),
      kind: form.get("kind"),
      name: form.get("name"),
      email: form.get("email"),
      orderId: form.get("orderId") || undefined,
      orderLineId: form.get("orderLineId") || undefined,
      paymentOutcome: form.get("paymentOutcome") || undefined,
      subject: form.get("subject"),
      description: form.get("description"),
      requestedResolution: form.get("requestedResolution") || undefined,
      acceptedDemoConditions: form.get("acceptedDemoConditions") === "on",
    },
  });
  return "data" in result ? { data: result.data } : { error: result.error };
}

export async function lookupPqrs(_state: Result<PqrsSummary>, form: FormData): Promise<Result<PqrsSummary>> {
  const result = await accountRequest<PqrsSummary>("/support/cases/lookup", {
    method: "POST",
    anonymous: true,
    body: { reference: form.get("reference"), privateCode: form.get("privateCode") },
  });
  return "data" in result ? { data: result.data } : { error: result.error };
}

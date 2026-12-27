"use server";

import type { PqrsLookup, PqrsReceipt } from "@ccraices/shared/pqrs";
import limits from "@ccraices/shared/pqrs-attachments.json";
import { accountRequest } from "../account-api";

export type Result<T> = { data?: T; error?: string };

export async function filePqrs(_state: Result<PqrsReceipt>, form: FormData): Promise<Result<PqrsReceipt>> {
  const submission = {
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
  };
  const files = form.getAll("attachments").filter((file): file is File => file instanceof File);
  if (files.length > limits.maxFiles || files.some(file => !file.size || file.size > limits.maxBytes)) {
    return { error: "Adjunta hasta dos archivos de máximo 2 MB cada uno." };
  }
  let path = "/support/cases";
  let body: typeof submission | FormData = submission;
  if (files.length) {
    path += "/with-attachments";
    const multipart = new FormData();
    multipart.set("payload", JSON.stringify({ submission, names: files.map(file => file.name) }));
    files.forEach(file => multipart.append("attachments", file, "attachment"));
    body = multipart;
  }
  const result = await accountRequest<PqrsReceipt>(path, {
    method: "POST", anonymous: "optional", body,
  });
  return "data" in result ? { data: result.data } : { error: result.error };
}

export async function lookupPqrs(_state: Result<PqrsLookup>, form: FormData): Promise<Result<PqrsLookup>> {
  const result = await accountRequest<PqrsLookup>("/support/cases/lookup", {
    method: "POST",
    anonymous: true,
    body: { reference: form.get("reference"), privateCode: form.get("privateCode") },
  });
  return "data" in result ? { data: result.data } : { error: result.error };
}

export async function requestPqrsReopening(form: FormData): Promise<Result<PqrsLookup>> {
  const result = await accountRequest<PqrsLookup>("/support/cases/reopen-requests", {
    method: "POST", anonymous: true,
    body: {
      reference: form.get("reference"), privateCode: form.get("privateCode"),
      requestKey: form.get("reopenKey"), reason: form.get("reason"),
    },
  });
  return "data" in result ? { data: result.data } : { error: result.error };
}

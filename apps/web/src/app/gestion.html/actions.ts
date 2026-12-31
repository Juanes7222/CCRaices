"use server";

import type { PqrsReturnStep } from "@ccraices/shared/pqrs";
import limits from "@ccraices/shared/pqrs-attachments.json";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { apiRequest } from "../account-api";
import { inboxPath, staffCookie, staffCookieOptions, staffRequest } from "./staff-api";

type FormState = { error?: string };
type StaffSession = { token: string; expiresAt: string };

export async function loginStaff(_: FormState, form: FormData): Promise<FormState> {
  const result = await apiRequest<StaffSession>("/support/staff/login", {
    method: "POST", body: { email: form.get("email"), password: form.get("password") },
  });
  if ("error" in result) return { error: result.error };
  (await cookies()).set(staffCookie, result.data.token, {
    ...staffCookieOptions, expires: new Date(result.data.expiresAt),
  });
  redirect(inboxPath);
}

export async function logoutStaff() {
  await staffRequest("/support/staff/logout", { method: "POST" });
  (await cookies()).set(staffCookie, "", { ...staffCookieOptions, maxAge: 0 });
  redirect(inboxPath);
}

export async function recordActivity(id: string, _: FormState, form: FormData): Promise<FormState> {
  const result = await staffRequest(inboxEndpoint(id) + "/activities", {
    method: "POST",
    body: {
      requestId: form.get("requestId"),
      revision: Number(form.get("revision") ?? -1),
      status: form.get("status"),
      priority: form.get("priority"),
      assigneeId: form.get("assigneeId") || null,
      note: form.get("note"),
      response: String(form.get("response") ?? "").trim() || undefined,
    },
  });
  if ("error" in result) {
    if (result.status === 401) redirect(inboxPath);
    return { error: result.error };
  }
  revalidatePath(inboxPath);
  revalidatePath(inboxPath + "/" + encodeURIComponent(id));
  return {};
}

export async function decideReopening(id: string, requestId: string, _: FormState, form: FormData): Promise<FormState> {
  const result = await staffRequest(inboxEndpoint(id) + "/reopen-requests/" + encodeURIComponent(requestId) + "/decision", {
    method: "POST",
    body: {
      revision: Number(form.get("revision") ?? -1),
      outcome: form.get("outcome"),
      response: form.get("response"),
    },
  });
  if ("error" in result) {
    if (result.status === 401) redirect(inboxPath);
    return { error: result.error };
  }
  revalidatePath(inboxPath);
  revalidatePath(inboxPath + "/" + encodeURIComponent(id));
  return {};
}

export async function decideReturn(id: string, requestId: string, revision: number, _: FormState, form: FormData): Promise<FormState> {
  const result = await staffRequest(inboxEndpoint(id) + "/return-decision", {
    method: "POST", body: { requestId, revision, outcome: form.get("outcome"), reason: form.get("reason") },
  });
  if ("error" in result) {
    if (result.status === 401) redirect(inboxPath);
    return { error: result.error };
  }
  revalidatePath(inboxPath);
  revalidatePath(inboxPath + "/" + encodeURIComponent(id));
  revalidatePath("/mis-pedidos/[id]", "page");
  revalidatePath("/mi-cuenta");
  revalidatePath("/mi-cuenta/notificaciones");
  return {};
}

export async function saveReturnProgress(
  id: string, requestId: string, step: PqrsReturnStep, _: FormState, form: FormData,
): Promise<FormState> {
  let body: { requestId: string; step: PqrsReturnStep } | FormData = { requestId, step };
  if (step === "refunded") {
    const receipt = form.get("receipt");
    if (!(receipt instanceof File) || !receipt.size || receipt.size > limits.maxBytes) {
      return { error: "Elige un comprobante de hasta 2 MB." };
    }
    body = new FormData();
    body.set("requestId", requestId);
    body.set("step", step);
    body.set("receiptName", receipt.name);
    body.set("receipt", receipt);
  }
  const result = await staffRequest(inboxEndpoint(id) + "/return-progress", { method: "POST", body });
  if ("error" in result) {
    if (result.status === 401) redirect(inboxPath);
    return { error: result.error };
  }
  revalidatePath(inboxPath + "/" + encodeURIComponent(id));
  revalidatePath("/mis-pedidos/[id]", "page");
  return {};
}

function inboxEndpoint(id: string) {
  return "/support/inbox/" + encodeURIComponent(id);
}

"use server";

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

function inboxEndpoint(id: string) {
  return "/support/inbox/" + encodeURIComponent(id);
}

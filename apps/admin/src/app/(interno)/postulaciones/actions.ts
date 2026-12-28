"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { panelRequest } from "../../api";
import { applicationUrl, applicationsPath, readFilters, type ApplicationSearch } from "./filters";

type State = { error?: string };

export async function reviewApplication(id: string, search: ApplicationSearch, _: State, form: FormData): Promise<State> {
  const path = "/" + encodeURIComponent(id);
  const result = await panelRequest("/applications" + path, { action: form.get("decision"), reason: form.get("reason") });
  if ("error" in result) return { error: result.error };
  revalidatePath(applicationsPath);
  revalidatePath(applicationsPath + path);
  const detail = applicationUrl(readFilters(search), id);
  redirect(detail + (detail.includes("?") ? "&" : "?") + "guardada=1");
}

export async function reviewDocument(applicationId: string, documentId: string, _: State, form: FormData): Promise<State> {
  const decision = form.get("decision");
  const path = "/" + encodeURIComponent(applicationId);
  const result = await panelRequest("/applications" + path + "/documents/" + encodeURIComponent(documentId),
    decision === "correction" ? { decision, reason: form.get("reason") } : { decision },
  );
  if ("error" in result) return { error: result.error };
  revalidatePath(applicationsPath);
  revalidatePath(applicationsPath + path);
  return {};
}

export async function onboardSupplier(id: string, _: State, form: FormData): Promise<State> {
  const path = "/" + encodeURIComponent(id);
  const result = await panelRequest("/applications" + path + "/alta", { unitNumber: form.get("unitNumber") });
  if ("error" in result) return { error: result.error };
  revalidatePath(applicationsPath);
  revalidatePath(applicationsPath + path);
  return {};
}

export async function activateSupplierStore(id: string, profileRevision: number, _: State, form: FormData): Promise<State> {
  const path = "/" + encodeURIComponent(id);
  const result = await panelRequest("/applications" + path + "/activacion", {
    profileRevision,
    confirmed: form.get("confirmed") === "on",
    reference: form.get("reference"),
  });
  if ("error" in result) return { error: result.error };
  revalidatePath(applicationsPath);
  revalidatePath(applicationsPath + path);
  return {};
}

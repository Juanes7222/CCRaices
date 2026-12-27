"use server";

import { redirect, RedirectType } from "next/navigation";
import { accountRequest } from "../../account-api";
import { applicationUrl, steps, stepUrl, type Section } from "./dossier-steps";

const fields = {
  contact: ["contactName", "phone", "legalKind"],
  location: ["departmentCode", "municipalityCode", "address", "dispatchPoint"],
  business: ["businessName", "reason", "product", "monthlyCapacity"],
} satisfies Record<Section, string[]>;

export async function saveSupplierDraft(
  section: Section, revision: number, _: { error?: string }, form: FormData,
): Promise<{ error?: string }> {
  const result = await accountRequest("/supplier/registration/draft", {
    method: "PUT",
    body: { section, revision, values: Object.fromEntries(fields[section].map(name => [name, form.get(name)])) },
  });
  if ("error" in result) {
    if (result.status === 401) redirect("/proveedores/registro?modo=postulacion");
    return { error: result.error };
  }
  const next = steps.findIndex(step => step.key === section) + 1;
  redirect(stepUrl(form.get("intent") === "stay" ? section : steps[next].key), RedirectType.replace);
}

export async function submitSupplierRegistration(
  draftId: string, revision: number, _: { error?: string }, form: FormData,
): Promise<{ error?: string }> {
  const result = await accountRequest("/supplier/registration", {
    method: "POST",
    body: { draftId, revision, confirmed: form.get("confirmed") === "yes" },
  });
  if ("error" in result) {
    if (result.status === 401) redirect(applicationUrl);
    return { error: result.error };
  }
  redirect(applicationUrl);
}

export async function acceptInvitation(invitationId: string, _: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const decline = form.get("intent") === "decline";
  if (!decline && form.get("intent") !== "accept") return { error: "Elige si quieres aceptar la invitación." };
  const result = await accountRequest("/supplier/registration/accept", { method: "POST", body: { invitationId, decline } });
  if ("error" in result) {
    if (result.status === 401) redirect("/proveedores/registro?modo=ingreso");
    return { error: result.error };
  }
  redirect(decline ? "/mi-cuenta" : "/proveedores");
}

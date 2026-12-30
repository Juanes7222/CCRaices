"use server";

import type { SavedCustomerAddress } from "@ccraices/shared/customers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { accountRequest } from "./account-api";

const addressId = z.uuid();
const addressesPath = "/customers/me/addresses";

export async function loadCustomerAddresses() {
  return accountRequest<SavedCustomerAddress[]>(addressesPath);
}

export async function saveAccountAddress(form: FormData): Promise<{ error?: string }> {
  const id = addressId.nullable().safeParse(form.get("id"));
  if (!id.success) return { error: "Revisa la dirección seleccionada." };
  const result = await accountRequest<void>(id.data ? `${addressesPath}/${id.data}` : addressesPath, {
    method: id.data ? "PUT" : "POST",
    body: {
      departmentCode: form.get("departmentCode"),
      municipalityCode: form.get("municipalityCode"),
      addressLine: form.get("addressLine"),
      addressDetails: form.get("addressDetails"),
    },
  });
  if ("error" in result) return { error: result.error };
  revalidatePath("/mi-cuenta");
  return {};
}

export async function manageAccountAddress(form: FormData): Promise<{ error?: string }> {
  const id = addressId.safeParse(form.get("id"));
  if (!id.success) return { error: "Revisa la dirección seleccionada." };
  const operation = form.get("operation");
  if (operation !== "default" && operation !== "remove") return { error: "Elige una acción para la dirección." };
  const path = `${addressesPath}/${id.data}`;
  const result = operation === "default" ? await accountRequest<void>(`${path}/default`, { method: "PUT" })
    : await accountRequest<void>(path, { method: "DELETE" });
  if ("error" in result && (operation !== "remove" || result.status !== 404)) return { error: result.error };
  revalidatePath("/mi-cuenta");
  return {};
}

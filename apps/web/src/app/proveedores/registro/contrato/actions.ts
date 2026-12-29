"use server";

import { revalidatePath } from "next/cache";
import { accountRequest } from "../../../account-api";

export async function acceptContract(id: string, version: number, _: { error?: string }, form: FormData) {
  const result = await accountRequest("/supplier/registration/" + encodeURIComponent(id) + "/contract/accept", {
    method: "POST", body: { version, confirmed: form.get("confirmed") === "on" },
  });
  if ("error" in result) return { error: result.error };
  revalidatePath("/proveedores/registro/contrato");
  return {};
}

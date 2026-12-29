"use server";

import { revalidatePath } from "next/cache";
import { panelRequest } from "../../api";

type State = { error?: string; saved?: boolean };

export async function addEmployee(_: State, form: FormData): Promise<State> {
  const result = await panelRequest("/staff", { email: form.get("email"), reason: form.get("reason") });
  if ("error" in result) return { error: result.error };
  revalidatePath("/equipo");
  return { saved: true };
}

export async function updateEmployee(id: string, revision: number, _: State, form: FormData): Promise<State> {
  const result = await panelRequest("/staff/" + encodeURIComponent(id), {
    revision, reason: form.get("reason"), active: form.get("active") === "on", permissions: form.getAll("permission"),
  });
  if ("error" in result) return { error: result.error };
  revalidatePath("/equipo");
  return { saved: true };
}

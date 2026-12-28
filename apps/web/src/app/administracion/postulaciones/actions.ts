"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { adminRequest } from "../catalogo/access";
import { applicationsPath } from "./filters";

type State = { error?: string };

export async function reviewApplication(id: string, backQuery: string, _: State, form: FormData): Promise<State> {
  const path = "/" + encodeURIComponent(id);
  const result = await adminRequest("/applications" + path, { action: form.get("decision"), reason: form.get("reason") });
  if ("error" in result) return { error: result.error };
  revalidatePath(applicationsPath);
  revalidatePath(applicationsPath + path);
  revalidatePath("/proveedores/registro");
  const query = new URLSearchParams(backQuery);
  query.set("guardada", "1");
  redirect(applicationsPath + path + "?" + query);
}

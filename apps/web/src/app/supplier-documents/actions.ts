"use server";

import { revalidatePath } from "next/cache";
import limits from "@ccraices/shared/supplier-documents.json";
import { accountRequest } from "../account-api";

type State = { error?: string };

export async function uploadDocument(applicationId: string, kind: string, replaces: string | undefined,
  _: State, form: FormData,
): Promise<State> {
  const file = form.get("file");
  if (!(file instanceof File) || !file.size || file.size > limits.maxBytes) return { error: "Elige un archivo de hasta 2 MB." };
  const data = new FormData();
  data.set("file", file);
  data.set("name", file.name);
  data.set("kind", kind);
  if (replaces) data.set("replaces", replaces);
  const result = await accountRequest("/supplier/registration/" + encodeURIComponent(applicationId) + "/documents", {
    method: "POST", body: data,
  });
  if ("error" in result) return { error: result.error };
  revalidatePath("/proveedores/registro/documentos");
  return {};
}

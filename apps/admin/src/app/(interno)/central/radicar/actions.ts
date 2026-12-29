"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import limits from "@ccraices/shared/pqrs-attachments.json";
import { panelRequest } from "../../../api";
import { casePath, centralPath } from "../filters";

export async function fileRequest(requestKey: string, fields: FormData): Promise<{ error?: string }> {
  const evidence = fields.getAll("evidence").filter((value): value is File => value instanceof File && Boolean(value.name));
  if (evidence.length > limits.maxFiles || evidence.some(file => !file.size || file.size > limits.maxBytes)) {
    return { error: "Adjunta hasta dos evidencias de máximo 2 MB que no estén vacías." };
  }
  const body = new FormData();
  body.set("requestKey", requestKey);
  for (const name of ["typeCode", "requester", "subject", "description"]) {
    body.set(name, String(fields.get(name) ?? ""));
  }
  body.set("evidenceNames", JSON.stringify(evidence.map(file => file.name)));
  for (const file of evidence) body.append("evidence", file, "evidence");
  const result = await panelRequest<{ id: string }>("/requests", body);
  if ("error" in result) return { error: result.error };
  revalidatePath(centralPath);
  redirect(casePath("internal", result.data.id));
}

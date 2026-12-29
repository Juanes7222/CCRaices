"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { panelRequest } from "../../../api";
import { appendRequestEvidence } from "../evidence-form";
import { casePath, centralPath } from "../filters";

export async function fileRequest(requestKey: string, fields: FormData): Promise<{ error?: string }> {
  const body = new FormData();
  body.set("requestKey", requestKey);
  for (const name of ["typeCode", "requester", "subject", "description"]) {
    body.set(name, String(fields.get(name) ?? ""));
  }
  const error = appendRequestEvidence(body, fields);
  if (error) return { error };
  const result = await panelRequest<{ id: string }>("/requests", body);
  if ("error" in result) return { error: result.error };
  revalidatePath(centralPath);
  redirect(casePath("internal", result.data.id));
}

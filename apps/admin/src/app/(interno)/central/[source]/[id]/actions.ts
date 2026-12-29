"use server";

import type { CaseAction, InternalRequestWorkAction } from "@ccraices/shared/internal-inbox";
import { revalidatePath } from "next/cache";
import { panelRequest } from "../../../../api";
import { casePath, centralPath } from "../../filters";
import { appendRequestEvidence } from "../../evidence-form";

type State = { error?: string; saved?: boolean };

async function saveWork(id: string, action: InternalRequestWorkAction, revision: number, fields: FormData): Promise<State> {
  const body = new FormData();
  body.set("action", action);
  body.set("revision", String(revision));
  body.set("reason", String(fields.get("reason") ?? ""));
  if (action === "schedule") {
    const date = fields.get("scheduledAt");
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(date)) {
      return { error: "Indica la fecha y hora programadas." };
    }
    body.set("scheduledAt", date + ":00-05:00");
  }
  const error = appendRequestEvidence(body, fields);
  if (error) return { error };
  const result = await panelRequest(`/requests/${encodeURIComponent(id)}/work`, body);
  if ("error" in result) return { error: result.error };
  revalidatePath(centralPath);
  revalidatePath(casePath("internal", id));
  return { saved: true };
}

export async function saveCase(
  source: string, id: string, action: CaseAction, revision: number, pqrsRevision: number | null, form: FormData,
): Promise<State> {
  const base = { revision, pqrsRevision, reason: form.get("reason") };
  let data;
  switch (action) {
    case "schedule":
    case "execute":
    case "verify":
      return saveWork(id, action, revision, form);
    case "assign": {
      const responsible = form.get("responsibleId");
      if (typeof responsible !== "string") return { error: "Elige un responsable." };
      data = { action, responsibleId: responsible || null };
      break;
    }
    case "escalate": {
      const escalated = form.get("escalated");
      if (escalated !== "yes" && escalated !== "no") return { error: "Elige el estado del escalamiento." };
      data = { action, escalated: escalated === "yes" };
      break;
    }
    case "deadline": {
      const date = form.get("dueAt");
      if (typeof date !== "string" || (date && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(date))) {
        return { error: "Indica una fecha y una hora de vencimiento válidas." };
      }
      data = { action, dueAt: date ? date + ":00-05:00" : null };
      break;
    }
    case "authorize":
      data = { action, outcome: form.get("outcome") };
      break;
  }
  const path = casePath(source, id);
  const result = await panelRequest(`/cases/${encodeURIComponent(source)}/${encodeURIComponent(id)}`, { ...base, ...data });
  if ("error" in result) return { error: result.error };
  revalidatePath(centralPath);
  revalidatePath(path);
  return { saved: true };
}

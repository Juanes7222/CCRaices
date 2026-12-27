import type { PqrsReopenRequest, PqrsStatus } from "@ccraices/shared/pqrs";
import { z } from "zod";

export const reopeningText = z.string().trim().overwrite(value => value.replace(/\r\n?/g, "\n"))
  .regex(/^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+$/u);

export const reopenFields = {
  reason: true, requestedAt: true, decision: true, response: true,
  decisionActivity: { select: { createdAt: true } },
} as const;
export const reopenOrder = [{ requestedAt: "desc" }, { id: "asc" }] as const;

export function canReopen(status: PqrsStatus) {
  return status === "resolved" || status === "closed";
}

export function summarizeReopening(row: {
  reason: string;
  requestedAt: Date;
  decision: "reopened" | "declined" | null;
  response: string | null;
  decisionActivity: { createdAt: Date } | null;
}): PqrsReopenRequest {
  return {
    reason: row.reason,
    requestedAt: row.requestedAt.toISOString(),
    decision: row.decision && row.response && row.decisionActivity
      ? { outcome: row.decision, response: row.response, decidedAt: row.decisionActivity.createdAt.toISOString() }
      : null,
  };
}

import type { createPrismaClient } from "@ccraices/database/client";
import type { InboxSource } from "@ccraices/shared/internal-inbox";

type DB = ReturnType<typeof createPrismaClient>;

export async function notifyCase(
  tx: Pick<DB, "$executeRaw">, recipientId: string | null, source: InboxSource, caseId: string, kind: "assigned" | "escalated",
) {
  if (!recipientId) return;
  await tx.$executeRaw`
    INSERT INTO public.internal_case_notices (recipient_id, source, case_id, kind)
    VALUES (${recipientId}::uuid, ${source}::internal_case_source, ${caseId}::uuid, ${kind}::internal_case_notice_kind)
  `;
}

export async function notifyPqrsAssignment(tx: Pick<DB, "pqrsStaff" | "$executeRaw">, caseId: string, assigneeId: string | null) {
  if (!assigneeId) return;
  const staff = await tx.pqrsStaff.findUnique({
    where: { id: assigneeId, active: true }, select: { internalCustomerId: true },
  });
  await notifyCase(tx, staff?.internalCustomerId ?? null, "pqrs", caseId, "assigned");
}

import type { createPrismaClient } from "@ccraices/database/client";
import type { CustomerProfile } from "@ccraices/shared/customers";
import type { CaseEvent, InternalRequestStatus, InternalRequestWorkAction } from "@ccraices/shared/internal-inbox";
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { hasPermission, requireInternalChange, requireInternalPermission } from "../internal/staff-access";
import { databaseTime } from "../orders/order-state";
import type { UploadedDocument } from "../uploads/private-document";
import { scanUpload } from "../uploads/scan";
import { queryInbox } from "./internal-inbox";
import { lockInternalRequest, readRequestEvidence } from "./internal-request-filing";

type DB = ReturnType<typeof createPrismaClient>;
const workByStatus: Partial<Record<InternalRequestStatus, InternalRequestWorkAction[]>> = {
  approved: ["schedule"], scheduled: ["schedule", "execute"], executed: ["verify"],
};
const previousStatus = z.enum(["approved", "scheduled", "executed"]);
const workBase = {
  revision: z.string().regex(/^(0|[1-9]\d{0,9})$/).transform(Number).pipe(z.int().min(0).max(2147483646)),
  reason: z.string().trim().min(3).max(500).regex(/^[^\p{Cc}]+$/u),
  evidenceNames: z.string().max(1024).optional(),
};
const workSchema = z.discriminatedUnion("action", [
  z.strictObject({ ...workBase, action: z.literal("schedule"), scheduledAt: z.iso.datetime({ offset: true })
    .transform(value => new Date(value)).pipe(z.date()) }),
  z.strictObject({ ...workBase, action: z.literal("execute") }),
  z.strictObject({ ...workBase, action: z.literal("verify") }),
]);

export function availableWork(status: InternalRequestStatus) {
  return workByStatus[status] ?? [];
}

export async function requestWorkHistory(db: Pick<DB, "internalRequestWorkEvent">, requestId: string): Promise<CaseEvent[]> {
  const rows = await db.internalRequestWorkEvent.findMany({
    where: { requestId }, orderBy: { revision: "desc" },
    select: { action: true, revision: true, previousStatus: true, scheduledAt: true, actorName: true, actorRole: true,
      reason: true, createdAt: true, evidence: { orderBy: { position: "asc" }, select: { id: true, name: true, byteSize: true } } },
  });
  return rows.map(row => ({
    id: "work-" + row.revision, action: row.action, actor: row.actorName, actorRole: row.actorRole,
    previous: previousStatus.parse(row.previousStatus), scheduledAt: row.scheduledAt?.toISOString() ?? null,
    reason: row.reason, createdAt: row.createdAt.toISOString(), evidence: row.evidence,
  }));
}

export async function recordRequestWork(db: DB, actor: CustomerProfile, id: string, body: unknown, files: UploadedDocument[] = []) {
  if (!z.uuid().safeParse(id).success) throw new NotFoundException("Solicitud interna no encontrada.");
  const parsed = workSchema.safeParse(body);
  if (!parsed.success) throw new BadRequestException("Revisa los datos de la actuación y escribe un motivo de 3 a 500 caracteres.");
  const input = parsed.data;
  const permission = `requests.${input.action}` as const;
  const profile = await requireInternalPermission(db, actor, permission);
  if (files.length && !hasPermission(profile, "requests.attach")) throw new ForbiddenException("Tu cuenta no tiene permiso para adjuntar evidencias.");
  const evidence = readRequestEvidence(input.evidenceNames, files);
  for (const file of evidence) await scanUpload(file.content);

  return db.$transaction(async tx => {
    const access = await requireInternalChange(tx, actor, permission);
    if (access.role === "legacy" || (evidence.length && !hasPermission(access, "requests.attach"))) {
      throw new ForbiddenException("Tu cuenta no tiene permiso para registrar esta actuación con evidencias.");
    }
    await lockInternalRequest(tx, id);
    const [row] = await queryInbox(tx, ["internal"], { source: "internal" }, id);
    if (!row || row.source !== "internal") throw new NotFoundException("Solicitud interna no encontrada.");
    if (input.revision !== row.revision) throw new ConflictException("El expediente cambió. Recárgalo antes de guardar otra actuación.");
    if (!availableWork(row.status).includes(input.action)) {
      throw new ConflictException("La actuación no está disponible en el estado actual de la solicitud.");
    }
    const scheduledAt = input.action === "schedule" ? input.scheduledAt : null;
    if (scheduledAt) {
      if (scheduledAt <= await databaseTime(tx)) throw new BadRequestException("Programa la ejecución para una fecha y hora futuras.");
      const previous = await tx.internalRequestWorkEvent.findFirst({
        where: { requestId: id, action: "schedule" }, orderBy: { revision: "desc" }, select: { scheduledAt: true },
      });
      if (previous?.scheduledAt?.getTime() === scheduledAt.getTime()) throw new BadRequestException("Elige una fecha y hora diferentes para reprogramar.");
    }
    const revision = row.revision + 1;
    await tx.internalCaseManagement.upsert({
      where: { source_caseId: { source: "internal", caseId: id } },
      create: { source: "internal", caseId: id, revision },
      update: { revision },
    });
    await tx.internalRequestWorkEvent.create({ data: {
      requestId: id, action: input.action, revision, scheduledAt, previousStatus: row.status,
      actorId: actor.id, actorName: actor.name, actorRole: access.role, reason: input.reason,
    } });
    if (evidence.length) {
      await tx.internalRequestEvidence.createMany({
        data: evidence.map(file => ({ ...file, requestId: id, workRevision: revision })),
      });
    }
    return { revision };
  }, { isolationLevel: "ReadCommitted" });
}

import type { createPrismaClient } from "@ccraices/database/client";
import type { CustomerProfile } from "@ccraices/shared/customers";
import type { PqrsReturnReview, PqrsStaffMember, PqrsStatus } from "@ccraices/shared/pqrs";
import limits from "@ccraices/shared/pqrs-attachments.json";
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { z } from "zod";
import { lockInternalAccess, requireInternalPermission } from "../internal/staff-access";
import { databaseTime } from "../orders/order-state";
import { activePqrsStaff } from "../suppliers/internal-inbox";
import { readPrivateDocument, type UploadedDocument } from "../uploads/private-document";
import { scanUpload } from "../uploads/scan";
import { pqrsPermissions, requirePqrsPermission } from "./pqrs-permissions";
import { reopeningText } from "./pqrs-reopening";
import { returnProgressFields, summarizeReturnDecision, summarizeReturnProgress, type ReturnDecisionRow, type ReturnProgressRow } from "./pqrs-summary";

type DB = ReturnType<typeof createPrismaClient>;
type DecisionActor = { staff: PqrsStaffMember } | { internal: CustomerProfile };
type AccessReader = Pick<DB, "$queryRaw" | "internalStaffAccess" | "catalogCreator" | "pqrsStaff">;
const permission = "pqrs.decide_return";
const requestId = z.uuidv4();
const decisionInput = z.strictObject({
  requestId, revision: z.int().min(0).max(2147483646),
  outcome: z.enum(["approved", "rejected"]), reason: reopeningText.min(3).max(4000),
});
const progressInput = z.discriminatedUnion("step", [
  z.strictObject({ requestId, step: z.literal("received") }),
  z.strictObject({ requestId, step: z.literal("refunded"), receiptName: z.string().max(limits.maxNameLength) }),
]);

export const RefundReceiptUpload = FileInterceptor("receipt", {
  limits: { files: 1, fileSize: limits.maxBytes + 1, fields: 3, fieldSize: 1024, parts: 5 },
});

export const returnReviewFields = {
  kind: true, status: true, customerId: true, orderId: true, orderLineId: true,
  activities: { where: { returnOutcome: { not: null } }, take: 1,
    select: { returnOutcome: true, response: true, createdAt: true, actorName: true } },
  returnProgress: { select: returnProgressFields },
} as const;

export function returnReview(row: {
  kind: string; status: PqrsStatus; orderId: string | null; orderLineId: string | null; customerId: string | null;
  activities: (ReturnDecisionRow & { actorName: string })[];
  returnProgress: ReturnProgressRow[];
}, permitted: boolean): PqrsReturnReview | null {
  if (row.kind !== "return" || !row.customerId || !row.orderId || !row.orderLineId) return null;
  const activity = row.activities.find(item => item.returnOutcome !== null);
  const decision = summarizeReturnDecision(activity);
  const progress = summarizeReturnProgress(row.returnProgress);
  return {
    canDecide: permitted && !decision && row.status !== "resolved" && row.status !== "closed",
    decision: decision && activity ? { ...decision, actor: activity.actorName } : null,
    progress,
    nextStep: permitted && decision?.outcome === "approved" && !progress.refund
      ? (progress.receivedAt ? "refunded" : "received") : null,
  };
}

async function returnStaff(db: AccessReader, actor: DecisionActor, writing: boolean): Promise<PqrsStaffMember> {
  if ("internal" in actor) {
    if (writing) await lockInternalAccess(db, actor.internal.id);
    await requireInternalPermission(db, actor.internal, permission);
    const linked = await activePqrsStaff(db, actor.internal.id);
    if (!linked) throw new ForbiddenException("Se requiere una cuenta activa de atención vinculada.");
    return linked;
  }
  requirePqrsPermission(await pqrsPermissions(db, actor.staff.id, writing), permission);
  return actor.staff;
}

async function lockReturnCase(tx: Pick<DB, "$queryRaw">, caseId: string) {
  await tx.$queryRaw`SELECT id FROM public.pqrs_cases WHERE id = ${caseId}::uuid FOR NO KEY UPDATE`;
}

export async function decideOrderReturn(db: DB, actor: DecisionActor, caseId: string, body: unknown) {
  if (!z.uuid().safeParse(caseId).success) throw new NotFoundException("Expediente no encontrado.");
  const parsed = decisionInput.safeParse(body);
  if (!parsed.success) throw new BadRequestException("Elige una decisión y escribe el motivo que verá el cliente.");
  const { requestId, revision, outcome, reason } = parsed.data;

  return db.$transaction(async tx => {
    const staff = await returnStaff(tx, actor, true);
    await lockReturnCase(tx, caseId);
    const row = await tx.pqrsCase.findUnique({ where: { id: caseId }, select: {
      ...returnReviewFields, revision: true, priority: true, assigneeId: true, assignee: { select: { name: true } },
    } });
    if (!row) throw new NotFoundException("Expediente no encontrado.");
    const review = returnReview(row, true);
    if (!review) throw new BadRequestException("El expediente no corresponde a una devolución vinculada a un producto de un pedido.");

    const saved = await tx.pqrsActivity.findUnique({ where: { id: requestId }, select: {
      caseId: true, actorId: true, revision: true, returnOutcome: true, response: true,
    } });
    if (saved) {
      if (saved.caseId === caseId && saved.actorId === staff.id && saved.revision === revision + 1
        && saved.returnOutcome === outcome && saved.response === reason) return { revision: saved.revision };
      throw new ConflictException("La decisión ya se guardó con otros datos. Recarga el expediente.");
    }
    if (review.decision) throw new ConflictException("Esta devolución ya tiene una decisión registrada.");
    if (row.revision !== revision) throw new ConflictException("El expediente cambió. Recárgalo antes de decidir.");
    if (!review.canDecide) throw new ConflictException("El estado del expediente no permite registrar esta decisión.");

    const nextRevision = revision + 1;
    await tx.pqrsCase.update({ where: { id: caseId }, data: { status: "responded", revision: nextRevision }, select: { id: true } });
    await tx.pqrsActivity.create({ data: {
      id: requestId, caseId, actorId: staff.id, actorName: staff.name, revision: nextRevision,
      previousStatus: row.status, status: "responded", previousPriority: row.priority, priority: row.priority,
      previousAssignee: row.assignee?.name ?? null, assignee: row.assignee?.name ?? null, assigneeId: row.assigneeId,
      note: "", response: reason, returnOutcome: outcome, createdAt: await databaseTime(tx),
    }, select: { id: true } });
    return { revision: nextRevision };
  }, { isolationLevel: "ReadCommitted" });
}

export async function advanceReturn(db: DB, actor: DecisionActor, caseId: string, body: unknown, file?: UploadedDocument) {
  if (!z.uuid().safeParse(caseId).success) throw new NotFoundException("Expediente no encontrado.");
  const parsed = progressInput.safeParse(body);
  if (!parsed.success) throw new BadRequestException("Revisa el paso de devolución y el comprobante del reembolso.");
  const { step, requestId } = parsed.data;
  if ((step === "refunded") !== Boolean(file)) {
    throw new BadRequestException(step === "refunded" ? "Adjunta el comprobante del reembolso." : "Registra primero la recepción del producto.");
  }
  const receipt = parsed.data.step === "refunded" && file ? readPrivateDocument(parsed.data.receiptName, file, limits) : null;
  if (file) {
    await returnStaff(db, actor, false);
    await scanUpload(file.buffer);
  }

  return db.$transaction(async tx => {
    const staff = await returnStaff(tx, actor, true);
    await lockReturnCase(tx, caseId);
    const row = await tx.pqrsCase.findUnique({ where: { id: caseId }, select: returnReviewFields });
    if (!row) throw new NotFoundException("Expediente no encontrado.");
    const review = returnReview(row, true);
    if (review?.decision?.outcome !== "approved") throw new ConflictException("El trámite requiere una devolución aprobada.");

    const saved = await tx.pqrsReturnProgress.findUnique({ where: { caseId_requestId: { caseId, requestId } }, select: {
      step: true, actorId: true, receiptName: true, receiptContent: true,
    } });
    if (saved) {
      const sameReceipt = receipt
        ? saved.receiptName === receipt.name && saved.receiptContent && Buffer.from(saved.receiptContent).equals(receipt.content)
        : saved.receiptName === null;
      if (saved.step === step && saved.actorId === staff.id && sameReceipt) return { saved: true };
      throw new ConflictException("El paso ya se guardó con otros datos. Recarga el expediente.");
    }
    if (review.nextStep !== step) {
      throw new ConflictException(step === "refunded" && !review.progress.receivedAt
        ? "Registra la recepción del producto antes de confirmar el reembolso." : "Recarga el expediente. El paso ya está registrado.");
    }
    await tx.pqrsReturnProgress.create({ data: {
      caseId, step, requestId, actorId: staff.id, createdAt: await databaseTime(tx),
      receiptName: receipt?.name, receiptByteSize: receipt?.byteSize, receiptContent: receipt?.content,
    }, select: { caseId: true } });
    return { saved: true };
  }, { isolationLevel: "ReadCommitted" });
}

export async function refundReceiptFile(db: Pick<DB, "pqrsReturnProgress">, caseId: string, owner?: { orderId: string; customerId: string }) {
  if (!z.uuid().safeParse(caseId).success || (owner && !z.uuid().safeParse(owner.orderId).success)) {
    throw new NotFoundException("Comprobante no encontrado.");
  }
  const file = await db.pqrsReturnProgress.findUnique({
    where: { caseId_step: { caseId, step: "refunded" },
      case: owner && { ...owner, order: { customerId: owner.customerId } } },
    select: { receiptName: true, receiptByteSize: true, receiptContent: true },
  });
  if (!file?.receiptName || !file.receiptByteSize || !file.receiptContent) throw new NotFoundException("Comprobante no encontrado.");
  return { name: file.receiptName, byteSize: file.receiptByteSize, content: file.receiptContent };
}

export async function internalRefundReceipt(db: DB, actor: CustomerProfile, caseId: string) {
  return db.$transaction(async tx => {
    await requireInternalPermission(tx, actor, "pqrs.read");
    if (!await activePqrsStaff(tx, actor.id)) throw new ForbiddenException("Se requiere una cuenta activa de atención vinculada.");
    return refundReceiptFile(tx, caseId);
  }, { isolationLevel: "RepeatableRead" });
}

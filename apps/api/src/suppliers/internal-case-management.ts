import { randomUUID } from "node:crypto";
import type { createPrismaClient } from "@ccraices/database/client";
import type { CustomerProfile } from "@ccraices/shared/customers";
import type { CaseAction, CaseEvent, InboxSource, InternalCaseDetail } from "@ccraices/shared/internal-inbox";
import type { InternalPermission } from "@ccraices/shared/internal-permissions";
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { notifyCase, notifyPqrsAssignment } from "../internal/case-notice-writer";
import { hasPermission, requireInternalChange, requireInternalPermission, rolePermissions } from "../internal/staff-access";
import { databaseTime } from "../orders/order-state";
import { activePqrsStaff, caseModule, queryInbox, serializeEntry, sourceSchema } from "./internal-inbox";
import { lockSupplierAccount } from "./supplier-access";
import { internalFiling, lockInternalRequest } from "./internal-request-filing";
import { availableWork, requestWorkHistory } from "./internal-request-work";
import { returnReview, returnReviewFields } from "../support/pqrs-returns";

type DB = ReturnType<typeof createPrismaClient>;
type Tx = Omit<DB, "$connect" | "$disconnect" | "$on" | "$use" | "$extends" | "$transaction">;
const actions = ["assign", "escalate", "deadline"] as const satisfies readonly CaseAction[];
const revision = z.int().min(0).max(2147483646);
const base = {
  revision, pqrsRevision: revision.nullable(),
  reason: z.string().trim().min(3).max(500).regex(/^[^\p{Cc}]+$/u),
};
const changeSchema = z.discriminatedUnion("action", [
  z.strictObject({ ...base, action: z.literal("assign"), responsibleId: z.uuid().nullable() }),
  z.strictObject({ ...base, action: z.literal("escalate"), escalated: z.boolean() }),
  z.strictObject({ ...base, action: z.literal("deadline"), dueAt: z.iso.datetime({ offset: true })
    .transform(value => new Date(value)).pipe(z.date()).nullable() }),
  z.strictObject({ ...base, action: z.literal("authorize"), outcome: z.enum(["approved", "rejected"]) }),
]);
type Change = z.output<typeof changeSchema>;

function caseKey(source: string, id: string) {
  const parsed = sourceSchema.safeParse(source);
  if (!parsed.success || !z.uuid().safeParse(id).success) throw new NotFoundException("Expediente no encontrado.");
  return { source: parsed.data, caseId: id };
}

function permission(source: InboxSource, action: typeof actions[number] | "read"): InternalPermission {
  return `${caseModule[source]}.${action}`;
}

async function pqrsIdentity(tx: Tx, source: InboxSource, actor: CustomerProfile) {
  if (source !== "pqrs") return null;
  const staff = await activePqrsStaff(tx, actor.id);
  if (!staff) throw new ForbiddenException("Se requiere una cuenta activa de atención vinculada.");
  return staff;
}

async function getCase(tx: Tx, source: InboxSource, id: string) {
  const [entry] = await queryInbox(tx, [source], { source }, id);
  if (!entry) throw new NotFoundException("Expediente no encontrado.");
  return entry;
}

async function eligibleStaff(tx: Tx, source: InboxSource, id?: string) {
  const read = permission(source, "read");
  if (source === "pqrs") {
    const staff = await tx.pqrsStaff.findMany({
      where: { active: true, id }, orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { id: true, name: true, internalCustomer: { select: {
        internalStaff: { select: { active: true, role: true, permissions: true } },
      } } },
    });
    return staff.filter(({ internalCustomer }) => {
      const access = internalCustomer?.internalStaff;
      return !access || (access.active && hasPermission({ permissions: rolePermissions(access.role, access.permissions) }, read));
    }).map(({ id, name }) => ({ id, name }));
  }
  const staff = await tx.internalStaffAccess.findMany({
    where: { active: true, customerId: id, customer: { googleFirebaseUid: { not: null } } },
    orderBy: [{ customer: { name: "asc" } }, { customerId: "asc" }],
    select: { role: true, permissions: true, customer: { select: { id: true, name: true } } },
  });
  return staff.filter(member => hasPermission({ permissions: rolePermissions(member.role, member.permissions) }, read))
    .map(member => member.customer);
}

async function caseEvents(tx: Tx, key: ReturnType<typeof caseKey>): Promise<CaseEvent[]> {
  const events = await tx.internalCaseEvent.findMany({
    where: key, orderBy: { revision: "desc" },
    select: { revision: true, action: true, actorName: true, reason: true, change: true, createdAt: true },
  });
  const managed = events.map(event => ({
    ...(event.change as object), action: event.action, id: "central-" + event.revision,
    actor: event.actorName, reason: event.reason, createdAt: event.createdAt.toISOString(),
  } as CaseEvent));
  if (key.source === "internal") {
    // Management and work share a revision sequence even if the database clock moves backwards.
    const work = await requestWorkHistory(tx, key.caseId);
    managed.push(...work);
    const eventRevision = (event: CaseEvent) => Number(event.id.split("-").at(-1));
    managed.sort((a, b) => eventRevision(b) - eventRevision(a));
    const decision = await tx.internalRequestDecision.findUnique({ where: { requestId: key.caseId },
      select: { actorName: true, actorRole: true, outcome: true, reason: true, createdAt: true } });
    if (decision && (decision.actorRole === "a1" || decision.actorRole === "a2")) {
      // The decision has no revision. It necessarily precedes all work on the request.
      const createdAt = decision.createdAt.toISOString();
      const firstWork = work.at(-1);
      const afterWork = firstWork ? managed.indexOf(firstWork) + 1 : 0;
      const older = managed.findIndex((event, index) => index >= afterWork && event.createdAt < createdAt);
      managed.splice(older < 0 ? managed.length : older, 0, {
        id: "authorization", action: "authorize", actor: decision.actorName, actorRole: decision.actorRole,
        next: decision.outcome, reason: decision.reason, createdAt,
      });
    }
  }
  if (key.source !== "pqrs") return managed;
  const pqrs = await tx.pqrsActivity.findMany({
    where: { caseId: key.caseId }, orderBy: { revision: "desc" },
    select: { id: true, actorName: true, note: true, response: true, returnOutcome: true, createdAt: true, previousStatus: true, status: true,
      previousPriority: true, priority: true, previousAssignee: true, assignee: true },
  });
  return managed.concat(pqrs.map((event): CaseEvent => ({
    id: event.id, action: "pqrs_activity", actor: event.actorName, reason: event.returnOutcome ? event.response ?? "" : event.note,
    returnOutcome: event.returnOutcome ?? undefined, createdAt: event.createdAt.toISOString(),
    previous: { status: event.previousStatus, priority: event.previousPriority, assignee: event.previousAssignee },
    next: { status: event.status, priority: event.priority, assignee: event.assignee },
  }))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function returnSubmission(tx: Tx, id: string) {
  type Submission = NonNullable<InternalCaseDetail["returnSubmission"]>;
  const [submission] = await tx.$queryRaw<Omit<Submission, "attachments">[]>`
    SELECT name, description, order_id AS "orderId", store, nullif(concat_ws(', ', product, nullif(variant, '')), '') AS product
    FROM public.internal_return_submissions WHERE id = ${id}::uuid
  `;
  if (!submission) throw new NotFoundException("Devolución no encontrada.");
  const attachments = await tx.$queryRaw<Submission["attachments"]>`
    SELECT id, name, byte_size AS "byteSize" FROM public.internal_return_evidence
    WHERE case_id = ${id}::uuid ORDER BY position
  `;
  return { ...submission, attachments };
}

export async function readInternalCase(db: DB, actor: CustomerProfile, source: string, id: string): Promise<InternalCaseDetail> {
  const key = caseKey(source, id);
  return db.$transaction(async tx => {
    const access = await requireInternalPermission(tx, actor, permission(key.source, "read"));
    await pqrsIdentity(tx, key.source, actor);
    const row = await getCase(tx, key.source, id);
    const allowed: CaseAction[] = actions.filter(action => hasPermission(access, permission(key.source, action)));
    if (row.source === "internal" && row.status === "pending_authorization" && hasPermission(access, "requests.authorize")) {
      allowed.push("authorize");
    }
    if (row.source === "internal") {
      allowed.push(...availableWork(row.status).filter(action => hasPermission(access, `requests.${action}`)));
    }
    const candidates = allowed.includes("assign") ? await eligibleStaff(tx, key.source) : [];
    const pqrs = row.source === "pqrs" && row.kind === "return"
      ? await tx.pqrsCase.findUnique({ where: { id }, select: returnReviewFields }) : null;
    return { entry: serializeEntry(row), revision: row.revision, pqrsRevision: row.pqrsRevision,
      responsibleId: row.responsibleId, actions: allowed, candidates, events: await caseEvents(tx, key),
      returnReview: pqrs ? returnReview(pqrs, hasPermission(access, "pqrs.decide_return")) : undefined,
      returnSubmission: pqrs ? await returnSubmission(tx, id) : undefined,
      filing: key.source === "internal" ? await internalFiling(tx, id) : undefined,
      canAttachWorkEvidence: key.source === "internal" && hasPermission(access, "requests.attach") };
  }, { isolationLevel: "RepeatableRead" });
}

export async function readReturnEvidence(db: DB, actor: CustomerProfile, caseId: string, attachmentId: string) {
  if (!z.uuid().safeParse(caseId).success || !z.uuid().safeParse(attachmentId).success) {
    throw new NotFoundException("Evidencia no encontrada.");
  }
  return db.$transaction(async tx => {
    await requireInternalPermission(tx, actor, "pqrs.read");
    await pqrsIdentity(tx, "pqrs", actor);
    const [file] = await tx.$queryRaw<{ name: string; byteSize: number; content: Uint8Array }[]>`
      SELECT name, byte_size AS "byteSize", content FROM public.internal_return_evidence
      WHERE id = ${attachmentId}::uuid AND case_id = ${caseId}::uuid
    `;
    if (!file) throw new NotFoundException("Evidencia no encontrada.");
    return file;
  }, { isolationLevel: "RepeatableRead" });
}

async function lockCase(tx: Tx, { source, caseId }: ReturnType<typeof caseKey>) {
  if (source === "pqrs") {
    await tx.$queryRaw`SELECT id FROM public.pqrs_cases WHERE id = ${caseId}::uuid FOR NO KEY UPDATE`;
  } else if (source === "catalog") {
    await tx.$queryRaw`SELECT id FROM public.supplier_catalog_requests WHERE id = ${caseId}::uuid FOR NO KEY UPDATE`;
  } else if (source === "internal") {
    await lockInternalRequest(tx, caseId);
  } else {
    const application = await tx.supplierApplication.findUnique({
      where: { id: caseId, storeId: null, businessName: { not: null } }, select: { customerId: true },
    });
    if (!application) throw new NotFoundException("Expediente no encontrado.");
    await lockSupplierAccount(tx, application.customerId);
    await tx.$queryRaw`SELECT id FROM public.supplier_applications WHERE id = ${caseId}::uuid FOR NO KEY UPDATE`;
  }
}

function stateChange(row: Awaited<ReturnType<typeof getCase>>, next: Exclude<Change, { action: "authorize" }>,
  responsible: { id: string; name: string } | null,
) {
  switch (next.action) {
    case "assign": return {
      previous: row.responsibleId && row.responsible ? { id: row.responsibleId, name: row.responsible } : null,
      next: responsible,
    };
    case "escalate": return { previous: row.escalated, next: next.escalated };
    case "deadline": return { previous: row.dueAt?.toISOString() ?? null, next: next.dueAt?.toISOString() ?? null };
  }
}

export async function updateInternalCase(db: DB, actor: CustomerProfile, source: string, id: string, input: unknown) {
  const key = caseKey(source, id);
  const parsed = changeSchema.safeParse(input);
  if (!parsed.success) throw new BadRequestException("Revisa los datos de la actuación y escribe un motivo de 3 a 500 caracteres.");
  const next = parsed.data;
  if (next.action === "authorize" && key.source !== "internal") throw new NotFoundException("Solicitud interna no encontrada.");
  return db.$transaction(async tx => {
    const access = await requireInternalChange(tx, actor, next.action === "authorize" ? "requests.authorize" : permission(key.source, next.action));
    await lockCase(tx, key);
    const staff = await pqrsIdentity(tx, key.source, actor);
    const row = await getCase(tx, key.source, id);
    if (next.revision !== row.revision || next.pqrsRevision !== row.pqrsRevision) {
      throw new ConflictException("El expediente cambió. Recárgalo antes de guardar otra actuación.");
    }
    if (next.action === "authorize") {
      if (access.role !== "a1" && access.role !== "a2") throw new ForbiddenException("La autorización corresponde a A1 o A2.");
      if (row.status !== "pending_authorization") {
        throw new ConflictException("La solicitud no tiene una autorización administrativa pendiente.");
      }
      await tx.internalRequestDecision.create({ data: {
        requestId: id, outcome: next.outcome, reason: next.reason, actorId: actor.id, actorName: actor.name, actorRole: access.role,
      } });
      return { revision: row.revision, pqrsRevision: row.pqrsRevision };
    }
    if ((next.action === "assign" && next.responsibleId === row.responsibleId) ||
      (next.action === "escalate" && next.escalated === row.escalated) ||
      (next.action === "deadline" && next.dueAt?.getTime() === row.dueAt?.getTime())) {
      throw new BadRequestException("La actuación debe cambiar el expediente.");
    }
    const [responsible] = next.action === "assign" && next.responsibleId
      ? await eligibleStaff(tx, key.source, next.responsibleId) : [];
    if (next.action === "assign" && next.responsibleId && !responsible) {
      throw new BadRequestException("Elige una cuenta activa con acceso al módulo.");
    }
    const createdAt = await databaseTime(tx);
    if (row.source === "pqrs" && staff && next.action === "assign" && row.pqrsRevision !== null) {
      const revision = row.pqrsRevision + 1;
      await tx.pqrsCase.update({ where: { id }, data: { assigneeId: next.responsibleId, revision }, select: { id: true } });
      await tx.pqrsActivity.create({ data: {
        id: randomUUID(), caseId: id, actorId: staff.id, actorName: staff.name, revision,
        previousStatus: row.status, status: row.status, previousPriority: row.priority, priority: row.priority,
        previousAssignee: row.responsible, assignee: responsible?.name, assigneeId: next.responsibleId, note: next.reason, createdAt,
      }, select: { id: true } });
      await notifyPqrsAssignment(tx, id, next.responsibleId);
      return { revision: row.revision, pqrsRevision: revision };
    }
    const revision = row.revision + 1;
    const data = { revision, responsibleId: next.action === "assign" ? next.responsibleId : undefined,
      escalated: next.action === "escalate" ? next.escalated : undefined,
      dueAt: next.action === "deadline" ? next.dueAt : undefined };
    await tx.internalCaseManagement.upsert({ where: { source_caseId: key }, create: { ...key, ...data }, update: data });
    await tx.internalCaseEvent.create({ data: {
      ...key, revision, action: next.action, actorId: actor.id, actorName: staff?.name ?? actor.name, reason: next.reason,
      change: stateChange(row, next, responsible ?? null), createdAt,
    } });
    if (next.action === "assign") await notifyCase(tx, next.responsibleId, key.source, id, "assigned");
    if (next.action === "escalate" && next.escalated) await notifyCase(tx, row.recipientId, key.source, id, "escalated");
    return { revision, pqrsRevision: row.pqrsRevision };
  }, { isolationLevel: "ReadCommitted" });
}

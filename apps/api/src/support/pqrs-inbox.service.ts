import { randomUUID } from "node:crypto";
import type { PqrsCaseDetail, PqrsInbox, PqrsStaffMember } from "@ccraices/shared/pqrs";
import type { InternalPermission } from "@ccraices/shared/internal-permissions";
import { pqrsPermissions, requirePqrsPermission } from "./pqrs-permissions";
import kinds from "@ccraices/shared/pqrs-types.json";
import workflow from "@ccraices/shared/pqrs-workflow.json";
import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { CatalogDatabase } from "../catalog/catalog.database";
import { notifyPqrsAssignment } from "../internal/case-notice-writer";
import { orderStatus, reservationFields } from "../orders/order-state";
import { pqrsDemoClient } from "./pqrs-demo";
import { canReopen, reopenFields, reopenOrder, reopeningText, summarizeReopening } from "./pqrs-reopening";
import { summarizePqrs } from "./pqrs-summary";
import { advanceReturn, decideOrderReturn, refundReceiptFile, returnReviewFields, returnReview } from "./pqrs-returns";
import type { UploadedDocument } from "../uploads/private-document";

const staffFields = { id: true, name: true } as const;
const inboxFields = {
  id: true, number: true, ticketNumber: true, subject: true, kind: true, status: true,
  priority: true, createdAt: true, assignee: { select: staffFields },
  _count: { select: { reopenRequests: { where: { decision: null } } } },
} as const;
const activityFields = {
  id: true, actorName: true, previousStatus: true, status: true, previousPriority: true,
  priority: true, previousAssignee: true, assignee: true, note: true, response: true, returnOutcome: true, createdAt: true,
} as const;
const status = z.enum(Object.keys(workflow.status) as (keyof typeof workflow.status)[]);
const priority = z.enum(Object.keys(workflow.priority) as (keyof typeof workflow.priority)[]);
const listQuery = z.strictObject({
  q: z.string().trim().max(120).optional(),
  status: status.optional(),
  priority: priority.optional(),
  kind: z.string().refine(value => Object.hasOwn(kinds, value)).optional(),
  assignee: z.union([z.uuid(), z.literal("unassigned")]).optional(),
  reopening: z.literal("pending").optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});
const activityText = z.string().trim().regex(/^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]*$/u);
const caseRevision = z.number().int().min(0).max(2147483646);
const activityBody = z.strictObject({
  requestId: z.uuidv4(),
  revision: caseRevision,
  status,
  priority,
  assigneeId: z.uuid().nullable(),
  note: activityText.max(2000).refine(value => value.length === 0 || value.length >= 3),
  response: activityText.overwrite(value => value.replace(/\r\n?/g, "\n")).min(3).max(4000).optional(),
});
const reopeningDecision = z.strictObject({
  revision: caseRevision,
  outcome: z.enum(["reopened", "declined"]),
  response: reopeningText.min(3).max(4000),
});
const pageSize = 25;

function search(q?: string) {
  if (!q) return {};
  const identifier = /^(RAD|TKT)-(\d{1,19})$/i.exec(q);
  if (identifier) {
    const number = BigInt(identifier[2]);
    const value = number <= 9223372036854775807n ? number : 0n;
    return identifier[1].toUpperCase() === "RAD" ? { number: value } : { ticketNumber: value };
  }
  return { subject: { contains: q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const } };
}

function inboxItem(row: Parameters<typeof summarizePqrs>[0] & {
  id: string; ticketNumber: bigint; subject: string; kind: string;
  priority: keyof typeof workflow.priority; assignee: PqrsStaffMember | null;
  _count: { reopenRequests: number };
}) {
  return {
    ...summarizePqrs(row), id: row.id, subject: row.subject, kind: row.kind, priority: row.priority,
    assignee: row.assignee, ticket: "TKT-" + row.ticketNumber.toString().padStart(6, "0"),
    pendingReopening: row._count.reopenRequests > 0,
  };
}

@Injectable()
export class PqrsInboxService {
  constructor(private readonly database: CatalogDatabase) {}

  async list(query: unknown): Promise<PqrsInbox> {
    const parsed = listQuery.safeParse(query);
    if (!parsed.success) throw new BadRequestException("Revisa los filtros de la bandeja.");
    const { q, page, assignee, reopening, ...filters } = parsed.data;
    const db = await pqrsDemoClient(this.database);
    const [rows, staff] = await Promise.all([
      db.pqrsCase.findMany({
        where: { ...filters, ...search(q), assigneeId: assignee === "unassigned" ? null : assignee,
          reopenRequests: reopening ? { some: { decision: null } } : undefined },
        orderBy: [{ priority: "desc" }, { createdAt: "asc" }, { id: "asc" }],
        skip: (page - 1) * pageSize, take: pageSize + 1, select: inboxFields,
      }),
      db.pqrsStaff.findMany({ where: { active: true }, orderBy: [{ name: "asc" }, { id: "asc" }], select: staffFields }),
    ]);
    return { cases: rows.slice(0, pageSize).map(inboxItem), page, hasMore: rows.length > pageSize, staff };
  }

  async detail(id: string, permissions: InternalPermission[]): Promise<PqrsCaseDetail> {
    this.validateId(id);
    const db = await pqrsDemoClient(this.database);
    const [row, staff] = await Promise.all([
      db.pqrsCase.findUnique({
        where: { id },
        select: {
          ...returnReviewFields, ...inboxFields, revision: true, name: true, email: true, description: true, requestedResolution: true,
          attachments: { orderBy: { position: "asc" }, select: { id: true, name: true, byteSize: true } },
          paymentOutcome: true, orderLine: { select: { nameSnapshot: true, variantSnapshot: true } },
          order: { select: {
            ...reservationFields, orderId: true, storeNameSnapshot: true,
            shippingQuote: { select: { storeSlug: true, subtotalCop: true, freightCop: true } },
            order: { select: { createdAt: true, lines: { orderBy: [{ skuSnapshot: "asc" }, { id: "asc" }],
              select: { nameSnapshot: true, variantSnapshot: true, skuSnapshot: true, quantity: true } } } },
          } },
          activities: { orderBy: { revision: "desc" }, select: activityFields },
          reopenRequests: { orderBy: [...reopenOrder], select: {
            ...reopenFields, id: true, decisionActivity: { select: { createdAt: true, actorName: true } },
          } },
        },
      }),
      db.pqrsStaff.findMany({ where: { active: true }, orderBy: [{ name: "asc" }, { id: "asc" }], select: staffFields }),
    ]);
    if (!row) throw new NotFoundException("Expediente no encontrado.");

    const { order, orderLine } = row;
    return {
      ...inboxItem(row), permissions, revision: row.revision, name: row.name, email: row.email,
      description: row.description, requestedResolution: row.requestedResolution, attachments: row.attachments, staff,
      returnReview: returnReview(row, permissions.includes("pqrs.decide_return")),
      order: order && {
        id: order.orderId, store: order.storeNameSnapshot ?? order.shippingQuote.storeSlug,
        createdAt: order.order.createdAt.toISOString(), status: orderStatus(order, new Date()),
        stockHoldUntil: order.stockHoldUntil.toISOString(),
        totalCop: order.shippingQuote.subtotalCop.plus(order.shippingQuote.freightCop).toNumber(),
        product: orderLine && [orderLine.nameSnapshot, orderLine.variantSnapshot].filter(Boolean).join(", "),
        payment: row.paymentOutcome,
        items: order.order.lines.map(line => ({
          sku: line.skuSnapshot, name: line.nameSnapshot, variant: line.variantSnapshot, count: line.quantity,
        })),
      },
      activities: row.activities.map(event => ({ ...event, createdAt: event.createdAt.toISOString() })),
      reopenRequests: row.reopenRequests.map(request => ({
        ...summarizeReopening(request), id: request.id, decidedBy: request.decisionActivity?.actorName ?? null,
      })),
    };
  }

  async attachment(caseId: string, id: string) {
    this.validateId(caseId);
    this.validateId(id);
    const db = await pqrsDemoClient(this.database);
    const file = await db.pqrsAttachment.findUnique({
      where: { id, caseId }, select: { name: true, byteSize: true, content: true },
    });
    if (!file) throw new NotFoundException("Adjunto no encontrado.");
    return file;
  }

  async decideReturn(id: string, staff: PqrsStaffMember, body: unknown) {
    return decideOrderReturn(await pqrsDemoClient(this.database), { staff }, id, body);
  }

  async recordReturnProgress(id: string, staff: PqrsStaffMember, body: unknown, file?: UploadedDocument) {
    return advanceReturn(await pqrsDemoClient(this.database), { staff }, id, body, file);
  }

  async refundReceipt(id: string) {
    return refundReceiptFile(await pqrsDemoClient(this.database), id);
  }

  async record(id: string, actor: PqrsStaffMember, body: unknown) {
    this.validateId(id);
    const parsed = activityBody.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Revisa los campos de la actuación. Cada texto debe tener al menos tres caracteres.");
    const next = parsed.data;
    const response = next.response ?? null;
    if (response && next.status !== "responded") {
      throw new BadRequestException("Selecciona Respondida para publicar una respuesta al cliente.");
    }
    const db = await pqrsDemoClient(this.database);
    return db.$transaction(async tx => {
      const permissions = await pqrsPermissions(tx, actor.id, true);
      await tx.$queryRaw`SELECT id FROM pqrs_cases WHERE id = ${id}::uuid FOR UPDATE`;
      const current = await tx.pqrsCase.findUnique({
        where: { id },
        select: { status: true, priority: true, revision: true, assignee: { select: staffFields },
          reopenRequests: { where: { decision: null }, take: 1, select: { id: true } } },
      });
      if (!current) throw new NotFoundException("Expediente no encontrado.");
      const saved = await tx.pqrsActivity.findUnique({ where: { id: next.requestId } });
      if (saved) {
        if (saved.caseId === id && saved.actorId === actor.id && saved.revision === next.revision + 1
          && saved.status === next.status && saved.priority === next.priority
          && saved.assigneeId === next.assigneeId && saved.note === next.note && saved.response === response) {
          return { revision: saved.revision };
        }
        throw new ConflictException("La actuación ya se guardó con otros datos. Recarga el expediente.");
      }
      if (current.revision !== next.revision) {
        throw new ConflictException("Otra actuación cambió el expediente. Recárgalo antes de continuar.");
      }
      const statusChanged = next.status !== current.status;
      const advancing = next.priority !== current.priority || (statusChanged && next.status !== "responded");
      const assigning = next.assigneeId !== (current.assignee?.id ?? null);
      if (advancing) requirePqrsPermission(permissions, "pqrs.advance");
      if (assigning) requirePqrsPermission(permissions, "pqrs.assign");
      if (response || (statusChanged && next.status === "responded")) requirePqrsPermission(permissions, "pqrs.respond");
      if (!advancing && !assigning && !response && !statusChanged) requirePqrsPermission(permissions, "pqrs.comment");
      if (next.status !== current.status && !workflow.transitions[current.status].includes(next.status)) {
        throw new ConflictException("El expediente no puede pasar a ese estado desde su estado actual.");
      }
      if (next.status !== current.status && current.reopenRequests.length) {
        throw new ConflictException("Decide la solicitud de reapertura antes de cambiar el estado.");
      }
      if (next.status === "responded" && current.status !== "responded" && !response) {
        throw new BadRequestException("Escribe la respuesta que el cliente podrá consultar.");
      }
      if (!response && !next.note) throw new BadRequestException("Escribe una nota interna para registrar la actuación.");
      const assignee = next.assigneeId === current.assignee?.id ? current.assignee
        : next.assigneeId ? await tx.pqrsStaff.findUnique({
          where: { id: next.assigneeId, active: true }, select: staffFields,
        }) : null;
      if (next.assigneeId && !assignee) throw new BadRequestException("Elige una cuenta de personal activa.");
      const revision = current.revision + 1;
      await tx.pqrsCase.update({ where: { id }, data: {
        status: next.status, priority: next.priority, assigneeId: next.assigneeId, revision,
      } });
      await tx.pqrsActivity.create({ data: {
        id: next.requestId, caseId: id, actorId: actor.id, actorName: actor.name, revision,
        previousStatus: current.status, status: next.status, previousPriority: current.priority, priority: next.priority,
        previousAssignee: current.assignee?.name, assignee: assignee?.name, assigneeId: next.assigneeId, note: next.note,
        response,
      } });
      if (assigning) await notifyPqrsAssignment(tx, id, next.assigneeId);
      return { revision };
    }, { isolationLevel: "ReadCommitted" });
  }

  async decideReopening(id: string, requestId: string, actor: PqrsStaffMember, body: unknown) {
    this.validateId(id);
    this.validateId(requestId);
    const parsed = reopeningDecision.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Elige una decisión y escribe una respuesta de al menos tres caracteres.");
    const { outcome, response, revision: expectedRevision } = parsed.data;
    const db = await pqrsDemoClient(this.database);
    return db.$transaction(async tx => {
      requirePqrsPermission(await pqrsPermissions(tx, actor.id, true), "pqrs.reopen");
      await tx.$queryRaw`SELECT id FROM pqrs_cases WHERE id = ${id}::uuid FOR UPDATE`;
      const request = await tx.pqrsReopenRequest.findUnique({
        where: { id: requestId, caseId: id },
        select: {
          decision: true, response: true, decisionActivity: { select: { actorId: true, revision: true } },
          case: { select: { status: true, revision: true, priority: true, assignee: { select: staffFields } } },
        },
      });
      if (!request) throw new NotFoundException("Solicitud de reapertura no encontrada.");
      if (request.decision) {
        const activity = request.decisionActivity;
        if (activity?.actorId === actor.id && activity.revision === expectedRevision + 1
          && request.decision === outcome && request.response === response) return { revision: activity.revision };
        throw new ConflictException("La solicitud de reapertura ya tiene una decisión.");
      }
      const current = request.case;
      if (current.revision !== expectedRevision || !canReopen(current.status)) {
        throw new ConflictException("El expediente cambió. Recárgalo antes de continuar.");
      }
      const status = outcome === "reopened" ? "in_review" : current.status;
      const revision = current.revision + 1;
      await tx.pqrsCase.update({ where: { id }, data: { status, revision } });
      const activity = await tx.pqrsActivity.create({
        data: {
          id: randomUUID(), caseId: id, actorId: actor.id, actorName: actor.name, revision,
          previousStatus: current.status, status, previousPriority: current.priority, priority: current.priority,
          previousAssignee: current.assignee?.name, assignee: current.assignee?.name, assigneeId: current.assignee?.id,
          note: outcome === "reopened" ? "Se aceptó la solicitud de reapertura." : "Se respondió la solicitud y el caso mantuvo su estado.",
        },
        select: { id: true },
      });
      await tx.pqrsReopenRequest.update({
        where: { id: requestId }, data: { decision: outcome, response, decisionActivityId: activity.id },
      });
      return { revision };
    }, { isolationLevel: "ReadCommitted" });
  }

  private validateId(id: string) {
    if (!z.uuid().safeParse(id).success) throw new NotFoundException("Expediente no encontrado.");
  }
}

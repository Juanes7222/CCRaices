import type { createPrismaClient } from "@ccraices/database/client";
import type { CustomerProfile } from "@ccraices/shared/customers";
import type { InboxSource, InternalInbox, InternalInboxEntry } from "@ccraices/shared/internal-inbox";
import type { InternalProfile } from "@ccraices/shared/internal-permissions";
import { BadRequestException } from "@nestjs/common";
import { z } from "zod";
import { hasPermission, requireInternalProfile } from "../internal/staff-access";

type DB = ReturnType<typeof createPrismaClient>;
const pageSize = 25;
export const sourceSchema = z.enum(["pqrs", "application", "catalog", "internal"]);
export const caseModule = { pqrs: "pqrs", application: "applications", catalog: "catalog", internal: "requests" } as const;
const sources = sourceSchema.options;
const statuses = [
  "pqrs:filed", "pqrs:in_review", "pqrs:responded", "pqrs:resolved", "pqrs:closed",
  "return:review", "return:approved", "return:received", "return:refunded", "return:rejected",
  "application:pending", "application:approved", "application:declined",
  "catalog:submitted", "catalog:approved", "catalog:declined", "catalog:published", "catalog:applied",
  "internal:filed", "internal:pending_authorization", "internal:approved", "internal:rejected",
  "internal:scheduled", "internal:executed", "internal:verified",
] as const;
const querySchema = z.strictObject({
  source: z.enum(["", ...sources]).default(""),
  status: z.enum(["", ...statuses]).default(""),
  q: z.string().trim().max(120).regex(/^[^\p{Cc}]*$/u).default(""),
  page: z.string().regex(/^[1-9]\d{0,3}$/).transform(Number).default(1),
  alert: z.enum(["", "overdue", "soon", "escalated"]).default(""),
  kind: z.enum(["", "return"]).default(""),
});

export function activePqrsStaff(tx: Pick<DB, "pqrsStaff">, customerId: string) {
  return tx.pqrsStaff.findUnique({
    where: { internalCustomerId: customerId, active: true }, select: { id: true, name: true },
  });
}

type InboxRow = InternalInboxEntry<Date> & {
  revision: number;
  pqrsRevision: number | null;
  responsibleId: string | null;
  recipientId: string | null;
};

export function serializeEntry({ revision, pqrsRevision, responsibleId, recipientId, ...row }: InboxRow): InternalInboxEntry {
  return { ...row, createdAt: row.createdAt.toISOString(), dueAt: row.dueAt?.toISOString() ?? null };
}

export async function readableCaseSources(tx: Pick<DB, "internalStaffAccess" | "catalogCreator" | "pqrsStaff">, actor: CustomerProfile,
  profile?: InternalProfile) {
  const access = profile ?? await requireInternalProfile(tx, actor);
  const readable = sources.filter(source => hasPermission(access, `${caseModule[source]}.read`));
  if (readable.includes("pqrs") && !await activePqrsStaff(tx, actor.id)) return readable.filter(source => source !== "pqrs");
  return readable;
}

export async function readInternalInbox(db: DB, actor: CustomerProfile, input: unknown): Promise<InternalInbox> {
  const parsed = querySchema.safeParse(input);
  if (!parsed.success) throw new BadRequestException("Revisa los filtros de la central.");
  return db.$transaction(async tx => {
    const access = await requireInternalProfile(tx, actor);
    const readable = await readableCaseSources(tx, actor, access);
    const [counts] = await tx.$queryRaw<InternalInbox["counts"][]>`
      SELECT count(*)::int AS "all",
        count(*) FILTER (WHERE source = 'pqrs' AND kind = 'return')::int AS returns,
        count(*) FILTER (WHERE alert = 'overdue')::int AS overdue,
        count(*) FILTER (WHERE alert = 'soon')::int AS soon,
        count(*) FILTER (WHERE escalated)::int AS escalated
      FROM public.internal_case_projection WHERE source = ANY(${readable}::text[])
    `;
    const rows = await queryInbox(tx, readable, parsed.data);
    return {
      counts,
      pqrsRestriction: readable.includes("pqrs") ? null : hasPermission(access, "pqrs.read") ? "profile" : "permission",
      canReadPqrs: readable.includes("pqrs"), sources: readable,
      canFileInternalRequest: hasPermission(access, "requests.create"),
      entries: rows.slice(0, pageSize).map(serializeEntry), hasMore: rows.length > pageSize,
    };
  }, { isolationLevel: "RepeatableRead" });
}

export function queryInbox(
  tx: Pick<DB, "$queryRaw">, readable: InboxSource[],
  { source = "", status = "", q = "", alert = "", kind = "", page = 1 }: Partial<z.output<typeof querySchema>>, id: string | null = null,
) {
  // The queue, case detail and notifications share the original cases and deadline rules.
  const orderCode = q.replace(/^#/, "").toLowerCase();
  return tx.$queryRaw<InboxRow[]>`
      WITH cases AS (
        SELECT c.*, p.order_id::text AS "returnOrder", p.product AS "returnProduct", p.store AS "returnStore", p.stage AS "returnStage"
        FROM public.internal_case_projection c
        LEFT JOIN public.internal_return_submissions p ON c.source = 'pqrs' AND c.kind = 'return' AND p.id = c.id
        WHERE c.source = ANY(${readable}::text[])
          AND (${kind} = '' OR (c.source = 'pqrs' AND c.kind = ${kind}))
      )
      SELECT source, id, reference, ticket, subject, context, kind, status, priority, "createdAt", "pendingReopening",
        revision, "pqrsRevision", "responsibleId", "recipientId", responsible, escalated, "dueAt", alert,
        "returnOrder", "returnProduct", "returnStore", "returnStage"
      FROM cases
      WHERE (${source} = '' OR source = ${source}) AND (${id}::uuid IS NULL OR id = ${id}::uuid)
        AND (${status} = '' OR source || ':' || status = ${status} OR 'return:' || "returnStage" = ${status})
        AND (${alert} = '' OR alert = ${alert} OR (${alert} = 'escalated' AND escalated))
        AND (${q} = '' OR strpos(lower(reference), lower(${q})) > 0 OR strpos(lower(ticket), lower(${q})) > 0
          OR strpos(lower(subject), lower(${q})) > 0 OR strpos(lower(context), lower(${q})) > 0
          OR strpos(lower(responsible), lower(${q})) > 0 OR strpos(lower("returnProduct"), lower(${q})) > 0
          OR (${orderCode} <> '' AND starts_with("returnOrder", ${orderCode})))
      ORDER BY urgency DESC, CASE alert WHEN 'overdue' THEN 0 WHEN 'soon' THEN 1 ELSE 2 END,
        CASE WHEN alert IS NOT NULL THEN "dueAt" END ASC, escalated DESC,
        CASE WHEN "pendingReopening" OR "returnStage" IN ('review', 'approved', 'received')
          OR status IN ('filed', 'pending', 'submitted', 'pending_authorization', 'in_review') THEN 0 ELSE 1 END,
        "createdAt" DESC, source ASC, id ASC
      OFFSET ${(page - 1) * pageSize} LIMIT ${pageSize + 1}
    `;
}

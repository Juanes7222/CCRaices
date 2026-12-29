import type { createPrismaClient } from "@ccraices/database/client";
import type { CustomerProfile } from "@ccraices/shared/customers";
import type { CaseNotification, InternalNotificationCount, InternalNotifications } from "@ccraices/shared/internal-notifications";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { lockInternalAccess } from "../internal/staff-access";
import { readableCaseSources } from "./internal-inbox";

type DB = ReturnType<typeof createPrismaClient>;
const pageSize = 25;
const notificationsQuery = z.strictObject({ page: z.string().regex(/^[1-9]\d{0,3}$/).transform(Number).default(1) });
const noticeId = z.string().max(96).regex(/^[a-z0-9:-]+$/);

export async function readCaseNotifications(db: DB, actor: CustomerProfile, input: unknown): Promise<InternalNotifications> {
  const parsed = notificationsQuery.safeParse(input);
  if (!parsed.success) throw new BadRequestException("Revisa la página de notificaciones.");
  return db.$transaction(async tx => {
    const readable = await readableCaseSources(tx, actor);
    const rows = await tx.$queryRaw<CaseNotification<Date>[]>`
      SELECT notice_key AS id, source, case_id AS "caseId", reference, subject, kind,
        created_at AS "createdAt", due_at AS "dueAt", read_at AS "readAt"
      FROM public.internal_case_notice_feed
      WHERE recipient_id = ${actor.id}::uuid AND source = ANY(${readable}::text[])
      ORDER BY created_at DESC, notice_key ASC
      OFFSET ${(parsed.data.page - 1) * pageSize} LIMIT ${pageSize + 1}
    `;
    return { hasMore: rows.length > pageSize, entries: rows.slice(0, pageSize).map(row => ({
      ...row, createdAt: row.createdAt.toISOString(), dueAt: row.dueAt?.toISOString() ?? null, readAt: row.readAt?.toISOString() ?? null,
    })) };
  }, { isolationLevel: "RepeatableRead" });
}

export async function countUnreadCaseNotifications(db: DB, actor: CustomerProfile): Promise<InternalNotificationCount> {
  return db.$transaction(async tx => {
    const readable = await readableCaseSources(tx, actor);
    const [count] = await tx.$queryRaw<InternalNotificationCount[]>`
      SELECT count(*)::int AS unread FROM public.internal_case_notice_feed
      WHERE recipient_id = ${actor.id}::uuid AND source = ANY(${readable}::text[]) AND read_at IS NULL
    `;
    return count;
  }, { isolationLevel: "RepeatableRead" });
}

export async function markCaseNotificationRead(db: DB, actor: CustomerProfile, id: string) {
  if (!noticeId.safeParse(id).success) throw new NotFoundException("Notificación no encontrada.");
  await db.$transaction(async tx => {
    await lockInternalAccess(tx, actor.id);
    const readable = await readableCaseSources(tx, actor);
    const [result] = await tx.$queryRaw<{ found: boolean }[]>`
      WITH visible AS (
        SELECT recipient_id, notice_key FROM public.internal_case_notice_feed
        WHERE recipient_id = ${actor.id}::uuid AND source = ANY(${readable}::text[]) AND notice_key = ${id}
      ), recorded AS (
        INSERT INTO public.internal_case_notice_reads (recipient_id, notice_key)
        SELECT recipient_id, notice_key FROM visible
        ON CONFLICT (recipient_id, notice_key) DO NOTHING
      )
      SELECT EXISTS (SELECT 1 FROM visible) AS found
    `;
    if (!result.found) throw new NotFoundException("Notificación no encontrada.");
  }, { isolationLevel: "ReadCommitted" });
}

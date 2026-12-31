import type { OrderNotification, OrderNotificationCount, OrderNotifications } from "@ccraices/shared/orders";
import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { z } from "zod";
import { CatalogDatabase } from "../catalog/catalog.database";

const pageSize = 25;
const notificationsQuery = z.strictObject({
  page: z.string().regex(/^[1-9]\d{0,3}$/).transform(Number).default(1),
  filter: z.enum(["read", "unread"]).optional(),
});
const noticeId = z.string().max(96).regex(/^[a-z0-9:-]+$/);

type NoticeRow = Omit<OrderNotification, "createdAt" | "readAt"> & { createdAt: Date; readAt: Date | null };

@Injectable()
export class OrderNotificationsService {
  constructor(private readonly database: CatalogDatabase) {}

  private get client() {
    if (!this.database.client) throw new ServiceUnavailableException("Las notificaciones del pedido no están disponibles.");
    return this.database.client;
  }

  async list(customerId: string, input: unknown): Promise<OrderNotifications> {
    const query = notificationsQuery.safeParse(input);
    if (!query.success) throw new BadRequestException("Revisa la página y el filtro de notificaciones.");
    const read = query.data.filter === undefined ? null : query.data.filter === "read";
    const rows = await this.client.$queryRaw<NoticeRow[]>`
      SELECT notice_key AS id, order_id AS "orderId", store_name AS "storeName", kind, note,
        created_at AS "createdAt", read_at AS "readAt"
      FROM public.customer_order_notice_feed
      WHERE recipient_id = ${customerId}::uuid
        AND (${read}::boolean IS NULL OR (read_at IS NOT NULL) = ${read}::boolean)
      ORDER BY created_at DESC, notice_key ASC
      OFFSET ${(query.data.page - 1) * pageSize} LIMIT ${pageSize + 1}
    `;
    return {
      hasMore: rows.length > pageSize,
      entries: rows.slice(0, pageSize).map(row => ({
        ...row, createdAt: row.createdAt.toISOString(), readAt: row.readAt?.toISOString() ?? null,
      })),
    };
  }

  async countUnread(customerId: string): Promise<OrderNotificationCount> {
    const [count] = await this.client.$queryRaw<OrderNotificationCount[]>`
      SELECT count(*)::int AS unread FROM public.customer_order_notice_feed
      WHERE recipient_id = ${customerId}::uuid AND read_at IS NULL
    `;
    return count;
  }

  async markRead(customerId: string, id: string) {
    if (!noticeId.safeParse(id).success) throw new NotFoundException("Notificación no encontrada.");
    const [result] = await this.client.$queryRaw<{ found: boolean }[]>`
      WITH visible AS (
        SELECT recipient_id, notice_key FROM public.customer_order_notice_feed
        WHERE recipient_id = ${customerId}::uuid AND notice_key = ${id}
      ), recorded AS (
        INSERT INTO public.customer_order_notice_reads (recipient_id, notice_key)
        SELECT recipient_id, notice_key FROM visible
        ON CONFLICT (recipient_id, notice_key) DO NOTHING
      )
      SELECT EXISTS (SELECT 1 FROM visible) AS found
    `;
    if (!result.found) throw new NotFoundException("Notificación no encontrada.");
  }
}

import { BadRequestException, NotFoundException } from "@nestjs/common";
import type { SalesReport } from "@ccraices/shared/reports";
import type { CatalogDatabase } from "../catalog/catalog.database";
import { z } from "zod";

type Database = NonNullable<CatalogDatabase["client"]>;
const period = z.union([
  z.object({ days: z.enum(["7", "30", "90"]).default("7"), from: z.undefined().optional(), to: z.undefined().optional() }),
  z.object({ days: z.undefined().optional(), from: z.iso.date(), to: z.iso.date() }),
]);
const bogota = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", dateStyle: "short" });
const storeFilter = z.string().min(1).max(64).optional();

export async function salesReport(db: Database, query: unknown, store: { id: string; slug: string; name: string } | null): Promise<SalesReport> {
  const parsed = period.safeParse(query);
  if (!parsed.success) throw new BadRequestException("Elige un período de 7, 30 o 90 días o indica las dos fechas.");
  const { from, to } = parsed.data;
  const today = bogota.format(new Date());
  const end = to ?? today;
  const days = from ? (Date.parse(end) - Date.parse(from)) / 86_400_000 + 1 : Number(parsed.data.days);
  if (days < 1 || days > 366 || end > today || (from && from < "0002-01-02")) {
    throw new BadRequestException("Elige hasta 366 días consecutivos, sin incluir fechas futuras.");
  }
  const storeId = store?.id ?? null;

  // One snapshot for both periods. Aggregate line quantities before joining to avoid counting a sale twice.
  const [report] = await db.$queryRaw<Pick<SalesReport, "daily" | "payments" | "fulfillment" | "products" | "leaders" | "stock">[]>`
    WITH bounds AS (
      SELECT ${end}::date - ${days}::int + 1 AS first_day
    ), scoped AS (
      SELECT o.id, o.store_id, o.created_at, q.subtotal_cop, (o.created_at AT TIME ZONE 'America/Bogota')::date AS day,
             CASE WHEN c.order_id IS NOT NULL THEN 'cancelled'
                  WHEN terminal.outcome = 'approved' THEN 'paid'
                  WHEN oc.stock_hold_until <= now() OR terminal.outcome = 'expired' THEN 'expired'
                  WHEN rejected.order_id IS NOT NULL THEN 'rejected'
                  ELSE 'pending' END AS status
      FROM public.orders o
      JOIN public.order_confirmations oc ON oc.order_id = o.id
      JOIN public.shipping_quotes q ON q.id = oc.shipping_quote_id
      LEFT JOIN public.simulated_payments terminal ON terminal.order_id = o.id AND terminal.outcome IN ('approved','expired')
      LEFT JOIN public.simulated_payments rejected ON rejected.order_id = o.id AND rejected.outcome = 'rejected'
      LEFT JOIN public.order_cancellations c ON c.order_id = o.id
      CROSS JOIN bounds
      WHERE o.created_at >= ((first_day - ${days}::int)::timestamp AT TIME ZONE 'America/Bogota')
        AND o.created_at < ((${end}::date + 1)::timestamp AT TIME ZONE 'America/Bogota')
        AND o.created_at <= now()
        AND (${storeId}::uuid IS NULL OR o.store_id = ${storeId}::uuid)
    ), paid_lines AS (
      SELECT s.id, s.day, s.created_at, s.store_id, l.product_id, l.sku_snapshot, l.name_snapshot, l.quantity, l.unit_price_cop
      FROM scoped s JOIN public.order_lines l ON l.order_id = s.id WHERE s.status = 'paid'
    ), paid AS (
      SELECT s.*, quantities.units FROM scoped s
      JOIN (SELECT id, SUM(quantity) AS units FROM paid_lines GROUP BY id) quantities USING (id)
    ), totals AS (
      SELECT day, SUM(subtotal_cop) AS sales, COUNT(*) AS paid, SUM(units) AS units FROM paid GROUP BY day
    ), calendar AS (
      SELECT first_day + offset_day AS date FROM bounds, generate_series(-${days}::int, ${days}::int - 1) offset_day
    ), current_orders AS (
      SELECT s.* FROM scoped s, bounds WHERE s.day >= first_day
    ), stages AS (
      SELECT COALESCE((
        SELECT e.stage::text FROM public.order_fulfillment_events e WHERE e.order_id = o.id
        ORDER BY e.stage DESC LIMIT 1
      ), 'waiting') AS stage FROM current_orders o WHERE o.status = 'paid'
    ), top_products AS (
      SELECT product_id, store_id, sku_snapshot AS code,
             SUM(quantity * unit_price_cop) AS sales, SUM(quantity) AS units
      FROM paid_lines, bounds WHERE day >= first_day
      GROUP BY product_id, store_id, sku_snapshot ORDER BY units DESC, sales DESC, code LIMIT 5
    ), products AS (
      SELECT p.code, p.sales, p.units, s.name AS shop,
             (SELECT name_snapshot FROM paid_lines l WHERE l.product_id = p.product_id
              ORDER BY l.created_at DESC, l.id DESC LIMIT 1) AS name
      FROM top_products p JOIN public.stores s ON s.id = p.store_id
    ), leaders AS (
      SELECT s.name, s.slug AS code, SUM(p.subtotal_cop) AS sales, SUM(p.units) AS units
      FROM paid p JOIN public.stores s ON s.id = p.store_id CROSS JOIN bounds
      WHERE ${storeId}::uuid IS NULL AND p.day >= first_day
      GROUP BY s.id, s.name, s.slug ORDER BY sales DESC, code LIMIT 5
    )
    SELECT
      (SELECT jsonb_agg(jsonb_build_object('date', date, 'sales', COALESCE(sales, 0),
          'paid', COALESCE(paid, 0), 'units', COALESCE(units, 0)) ORDER BY date)
        FROM calendar LEFT JOIN totals ON totals.day = calendar.date) AS daily,
      (SELECT jsonb_build_object(
          'paid', COUNT(*) FILTER (WHERE status = 'paid'), 'pending', COUNT(*) FILTER (WHERE status = 'pending'),
          'rejected', COUNT(*) FILTER (WHERE status = 'rejected'), 'expired', COUNT(*) FILTER (WHERE status = 'expired'),
          'cancelled', COUNT(*) FILTER (WHERE status = 'cancelled')) FROM current_orders) AS payments,
      (SELECT jsonb_build_object(
          'waiting', COUNT(*) FILTER (WHERE stage = 'waiting'), 'preparing', COUNT(*) FILTER (WHERE stage = 'preparing'),
          'ready', COUNT(*) FILTER (WHERE stage = 'ready'), 'shipped', COUNT(*) FILTER (WHERE stage IN ('shipped', 'delivered')))
        FROM stages) AS fulfillment,
      COALESCE((SELECT jsonb_agg(products ORDER BY units DESC, sales DESC, code) FROM products), '[]') AS products,
      COALESCE((SELECT jsonb_agg(leaders ORDER BY sales DESC, code) FROM leaders), '[]') AS leaders,
      (SELECT jsonb_build_object(
          'available', COUNT(*) FILTER (WHERE available_stock > 3), 'low', COUNT(*) FILTER (WHERE available_stock BETWEEN 1 AND 3),
          'empty', COUNT(*) FILTER (WHERE available_stock = 0))
        FROM public.public_catalog_projection
        WHERE ${storeId}::uuid IS NULL OR store_id = ${storeId}::uuid) AS stock
  `;
  return { ...report, days, custom: !!from, today, store: store?.slug ?? null, storeName: store?.name ?? null };
}

export async function internalSalesReport(db: Database, query: unknown, storeInput: unknown) {
  const store = storeFilter.safeParse(storeInput);
  if (!store.success) throw new BadRequestException("Revisa la tienda seleccionada.");
  const stores = await db.store.findMany({
    where: { OR: [{ isPublished: true }, { orders: { some: {} } }] },
    select: { id: true, slug: true, name: true }, orderBy: [{ name: "asc" }, { slug: "asc" }],
  });
  const selected = stores.find(item => item.slug === store.data);
  if (store.data && !selected) throw new NotFoundException("Tienda no encontrada.");
  return { ...await salesReport(db, query, selected ?? null), stores: stores.map(({ slug, name }) => ({ slug, name })) };
}

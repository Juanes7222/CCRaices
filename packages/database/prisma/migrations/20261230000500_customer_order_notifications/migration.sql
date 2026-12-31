BEGIN;

CREATE TABLE public.customer_order_notice_reads (
    recipient_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE ON UPDATE CASCADE,
    notice_key VARCHAR(96) NOT NULL,
    read_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (recipient_id, notice_key)
);

CREATE VIEW public.customer_order_notice_feed AS
WITH notices AS (
    SELECT e.order_id, e.order_id::text || ':' || e.stage::text AS notice_key,
        e.stage::text AS kind, e.created_at, NULL::text AS note
    FROM public.order_fulfillment_events e
    WHERE e.stage IN ('shipped', 'delivered')

    UNION ALL

    SELECT u.order_id, u.order_id::text || ':update:' || u.request_id::text,
        'update', u.created_at, u.note
    FROM public.order_shipment_updates u
)
SELECT n.notice_key, c.customer_id AS recipient_id, n.order_id, n.kind, n.note, n.created_at,
    coalesce(c.store_name_snapshot, q.store_slug) AS store_name, r.read_at
FROM notices n
JOIN public.order_confirmations c ON c.order_id = n.order_id
JOIN public.shipping_quotes q ON q.id = c.shipping_quote_id
LEFT JOIN public.customer_order_notice_reads r ON r.recipient_id = c.customer_id AND r.notice_key = n.notice_key
WHERE c.customer_id IS NOT NULL;

COMMIT;

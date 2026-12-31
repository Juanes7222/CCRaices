BEGIN;

CREATE TYPE public.pqrs_return_outcome AS ENUM ('approved', 'rejected');

ALTER TABLE public.pqrs_activities
    ADD COLUMN return_outcome public.pqrs_return_outcome,
    ADD CONSTRAINT pqrs_activities_return_decision_response_check CHECK (
        return_outcome IS NULL OR (status = 'responded' AND response IS NOT NULL AND char_length(btrim(response)) >= 3)
    );

CREATE UNIQUE INDEX pqrs_activities_one_return_decision_per_case
    ON public.pqrs_activities (case_id) WHERE return_outcome IS NOT NULL;

CREATE OR REPLACE VIEW public.customer_order_notice_feed AS
WITH notices AS (
    SELECT e.order_id, e.order_id::text || ':' || e.stage::text AS notice_key,
        e.stage::text AS kind, e.created_at, NULL::text AS note
    FROM public.order_fulfillment_events e
    WHERE e.stage IN ('shipped', 'delivered')

    UNION ALL

    SELECT u.order_id, u.order_id::text || ':update:' || u.request_id::text,
        'update', u.created_at, u.note
    FROM public.order_shipment_updates u

    UNION ALL

    SELECT p.order_id, p.order_id::text || ':return:' || a.id::text,
        'return_' || a.return_outcome::text, a.created_at, a.response
    FROM public.pqrs_activities a
    JOIN public.pqrs_cases p ON p.id = a.case_id
    JOIN public.order_confirmations o ON o.order_id = p.order_id AND o.customer_id = p.customer_id
    WHERE a.return_outcome IS NOT NULL AND p.kind = 'return' AND p.order_line_id IS NOT NULL
)
SELECT n.notice_key, c.customer_id AS recipient_id, n.order_id, n.kind, n.note, n.created_at,
    coalesce(c.store_name_snapshot, q.store_slug) AS store_name, r.read_at
FROM notices n
JOIN public.order_confirmations c ON c.order_id = n.order_id
JOIN public.shipping_quotes q ON q.id = c.shipping_quote_id
LEFT JOIN public.customer_order_notice_reads r ON r.recipient_id = c.customer_id AND r.notice_key = n.notice_key
WHERE c.customer_id IS NOT NULL;

COMMIT;

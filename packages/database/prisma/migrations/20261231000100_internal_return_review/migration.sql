BEGIN;

CREATE VIEW public.internal_return_submissions AS
SELECT p.id, p.name, p.description, p.order_id, p.order_line_id,
       coalesce(o.store_name_snapshot, q.store_slug) AS store,
       l.name_snapshot AS product, l.variant_snapshot AS variant,
       CASE
         WHEN p.order_line_id IS NULL OR p.customer_id IS NULL THEN NULL
         WHEN progress.step IS NOT NULL THEN progress.step::text
         WHEN decision.return_outcome IS NOT NULL THEN decision.return_outcome::text
         WHEN p.status NOT IN ('closed', 'resolved') THEN 'review'
       END AS stage
FROM public.pqrs_cases p
LEFT JOIN public.order_confirmations o ON o.order_id = p.order_id
LEFT JOIN public.shipping_quotes q ON q.id = o.shipping_quote_id
LEFT JOIN public.order_lines l ON l.order_id = p.order_id AND l.id = p.order_line_id
LEFT JOIN public.pqrs_activities decision ON decision.case_id = p.id AND decision.return_outcome IS NOT NULL
LEFT JOIN LATERAL (
  SELECT step FROM public.pqrs_return_progress
  WHERE case_id = p.id ORDER BY (step = 'refunded') DESC LIMIT 1
) progress ON true
WHERE p.kind = 'return';

CREATE VIEW public.internal_return_evidence AS
SELECT a.id, a.case_id, a.position, a.name, a.byte_size, a.content
FROM public.pqrs_attachments a
JOIN public.pqrs_cases p ON p.id = a.case_id
WHERE p.kind = 'return';

COMMIT;

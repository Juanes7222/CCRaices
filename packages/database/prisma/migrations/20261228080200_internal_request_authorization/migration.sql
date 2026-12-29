BEGIN;

CREATE TYPE internal_request_outcome AS ENUM ('approved', 'rejected');

CREATE TABLE internal_request_decisions (
  request_id UUID PRIMARY KEY REFERENCES internal_requests(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  outcome internal_request_outcome NOT NULL,
  reason VARCHAR(500) NOT NULL CHECK (length(trim(reason)) >= 3),
  actor_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  actor_name VARCHAR(100) NOT NULL,
  actor_role internal_role NOT NULL CHECK (actor_role IN ('a1', 'a2')),
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT statement_timestamp()
);

CREATE OR REPLACE VIEW internal_case_projection AS
SELECT * FROM public.original_case_projection
UNION ALL
SELECT 'internal', r.id,
  'RAD-INT-' || lpad(r.number::text, greatest(6, length(r.number::text)), '0'),
  'TKT-INT-' || lpad(r.ticket_number::text, greatest(6, length(r.ticket_number::text)), '0'),
  r.subject, r.requester, r.type_code,
  coalesce(decision.outcome::text, CASE WHEN category.requires_admin_approval THEN 'pending_authorization' ELSE 'filed' END),
  NULL, 1, r.created_at, false, NULL,
  coalesce(m.revision, 0), coalesce(m.escalated, false), m.due_at, m.responsible_id, responsible.name,
  m.responsible_id,
  CASE WHEN decision.outcome = 'rejected' THEN NULL
       WHEN m.due_at <= statement_timestamp() THEN 'overdue'
       WHEN m.due_at <= statement_timestamp() + interval '24 hours' THEN 'soon' END
FROM public.internal_requests r
JOIN public.request_types t ON t.code = r.type_code
LEFT JOIN public.request_categories category ON category.code = t.category_code
LEFT JOIN public.internal_request_decisions decision ON decision.request_id = r.id
LEFT JOIN public.internal_case_management m ON m.source = 'internal' AND m.case_id = r.id
LEFT JOIN public.customers responsible ON responsible.id = m.responsible_id;

COMMIT;

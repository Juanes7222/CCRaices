BEGIN;

CREATE TYPE internal_case_notice_kind AS ENUM ('assigned', 'escalated');

CREATE TABLE internal_case_notices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE ON UPDATE CASCADE,
  source internal_case_source NOT NULL,
  case_id UUID NOT NULL,
  kind internal_case_notice_kind NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT statement_timestamp()
);

CREATE INDEX internal_case_notices_recipient_id_created_at_id_idx
  ON internal_case_notices (recipient_id, created_at DESC, id);

CREATE TABLE internal_case_notice_reads (
  recipient_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE ON UPDATE CASCADE,
  notice_key VARCHAR(96) NOT NULL,
  read_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (recipient_id, notice_key)
);

CREATE INDEX internal_case_events_latest_deadline_idx
  ON internal_case_events (source, case_id, revision DESC) WHERE action = 'deadline';

CREATE VIEW internal_case_projection AS
WITH inbox AS (
  SELECT 'pqrs'::text AS source, p.id,
    'RAD-' || lpad(p.reference_number::text, greatest(6, length(p.reference_number::text)), '0') AS reference,
    'TKT-' || lpad(p.ticket_number::text, greatest(6, length(p.ticket_number::text)), '0') AS ticket,
    p.subject, assignee.name AS context, p.kind, p.status::text AS status, p.priority::text AS priority,
    p.created_at AS "createdAt",
    EXISTS (SELECT 1 FROM public.pqrs_reopen_requests rr WHERE rr.case_id = p.id AND rr.decision IS NULL) AS "pendingReopening",
    CASE p.priority WHEN 'critical' THEN 3 WHEN 'high' THEN 2 WHEN 'low' THEN 0 ELSE 1 END AS urgency,
    p.revision AS "pqrsRevision", p.assignee_id AS "pqrsAssignee",
    CASE WHEN assignee.active THEN assignee.internal_customer_id END AS "pqrsRecipient",
    p.status IN ('resolved', 'closed') AS finished
  FROM public.pqrs_cases p LEFT JOIN public.pqrs_staff assignee ON assignee.id = p.assignee_id

  UNION ALL

  SELECT 'application', a.id, a.id::text, NULL, a.business_name, c.name,
    NULL, a.status::text, NULL, a.created_at, false, 1, NULL, NULL, NULL,
    a.status = 'declined' OR onboarding.activated_at IS NOT NULL
  FROM public.supplier_applications a JOIN public.customers c ON c.id = a.customer_id
  LEFT JOIN public.supplier_onboardings onboarding ON onboarding.application_id = a.id
  WHERE a.store_id IS NULL AND a.business_name IS NOT NULL

  UNION ALL

  SELECT 'catalog', r.id, r.id::text, NULL,
    coalesce(nullif(r.proposal->>'name', ''), nullif(r.previous->>'name', ''), nullif(r.proposal->>'sku', ''), 'Producto nuevo'),
    s.name, r.kind, r.status::text, NULL, coalesce(r.submitted_at, r.created_at), false, 1, NULL, NULL, NULL,
    r.status IN ('declined', 'published', 'applied')
  FROM public.supplier_catalog_requests r JOIN public.stores s ON s.id = r.store_id
  WHERE r.status IN ('submitted', 'approved', 'declined', 'published') OR (r.status = 'applied' AND r.submitted_at IS NOT NULL)
)
SELECT inbox.source, inbox.id, inbox.reference, inbox.ticket, inbox.subject, inbox.context,
  inbox.kind, inbox.status, inbox.priority, inbox.urgency, inbox."createdAt", inbox."pendingReopening", inbox."pqrsRevision",
  coalesce(m.revision, 0) AS revision, coalesce(m.escalated, false) AS escalated, m.due_at AS "dueAt",
  coalesce(inbox."pqrsAssignee", m.responsible_id) AS "responsibleId",
  CASE WHEN inbox.source = 'pqrs' THEN inbox.context ELSE responsible.name END AS responsible,
  CASE WHEN inbox.source = 'pqrs' THEN inbox."pqrsRecipient" ELSE m.responsible_id END AS "recipientId",
  CASE WHEN inbox.finished THEN NULL
    WHEN m.due_at <= statement_timestamp() THEN 'overdue'
    WHEN m.due_at <= statement_timestamp() + interval '24 hours' THEN 'soon' END AS alert
FROM inbox
LEFT JOIN public.internal_case_management m ON m.source = inbox.source::internal_case_source AND m.case_id = inbox.id
LEFT JOIN public.customers responsible ON responsible.id = m.responsible_id;

CREATE VIEW internal_case_notice_feed AS
SELECT notice.notice_key, notice.recipient_id, notice.source, notice.case_id, notice.reference, notice.subject,
  notice.kind, notice.created_at, notice.due_at, receipt.read_at
FROM (
  SELECT 'event:' || n.id::text AS notice_key, n.recipient_id, c.source, c.id AS case_id, c.reference, c.subject,
    n.kind::text AS kind, n.created_at, NULL::timestamptz AS due_at
  FROM public.internal_case_notices n
  JOIN public.internal_case_projection c ON c.source = n.source::text AND c.id = n.case_id

  UNION ALL

  SELECT 'deadline:' || c.source || ':' || c.id::text || ':' || deadline.revision::text,
    c."recipientId", c.source, c.id, c.reference, c.subject, 'due_soon',
    greatest(deadline.created_at, c."dueAt" - interval '24 hours'), c."dueAt"
  FROM public.internal_case_projection c
  JOIN LATERAL (
    SELECT e.revision, e.created_at FROM public.internal_case_events e
    WHERE e.source = c.source::internal_case_source AND e.case_id = c.id AND e.action = 'deadline'
    ORDER BY e.revision DESC LIMIT 1
  ) deadline ON true
  WHERE c.alert = 'soon' AND c."recipientId" IS NOT NULL
) notice
LEFT JOIN public.internal_case_notice_reads receipt
  ON receipt.recipient_id = notice.recipient_id AND receipt.notice_key = notice.notice_key;

COMMIT;

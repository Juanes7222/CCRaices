BEGIN;

CREATE TYPE internal_request_work_action AS ENUM ('schedule', 'execute', 'verify');

CREATE TABLE internal_request_work_events (
  request_id UUID NOT NULL REFERENCES internal_requests(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  revision INTEGER NOT NULL CHECK (revision > 0),
  action internal_request_work_action NOT NULL,
  previous_status VARCHAR(10) NOT NULL,
  scheduled_at TIMESTAMPTZ(3),
  actor_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  actor_name VARCHAR(100) NOT NULL,
  actor_role internal_role NOT NULL,
  reason VARCHAR(500) NOT NULL CHECK (length(trim(reason)) >= 3),
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (request_id, revision),
  CHECK (
    (action = 'schedule' AND previous_status IN ('approved', 'scheduled') AND scheduled_at IS NOT NULL)
    OR (action = 'execute' AND previous_status = 'scheduled' AND scheduled_at IS NULL)
    OR (action = 'verify' AND previous_status = 'executed' AND scheduled_at IS NULL)
  )
);

ALTER TABLE internal_request_evidence
  ADD COLUMN work_revision INTEGER,
  ADD CONSTRAINT internal_request_evidence_work_event_fkey
    FOREIGN KEY (request_id, work_revision) REFERENCES internal_request_work_events(request_id, revision)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  DROP CONSTRAINT internal_request_evidence_request_id_position_key;

CREATE UNIQUE INDEX internal_request_evidence_filing_positions
  ON internal_request_evidence (request_id, position) WHERE work_revision IS NULL;
CREATE UNIQUE INDEX internal_request_evidence_work_positions
  ON internal_request_evidence (request_id, work_revision, position) WHERE work_revision IS NOT NULL;

CREATE OR REPLACE VIEW internal_case_projection AS
SELECT * FROM public.original_case_projection
UNION ALL
SELECT 'internal', r.id,
  'RAD-INT-' || lpad(r.number::text, greatest(6, length(r.number::text)), '0'),
  'TKT-INT-' || lpad(r.ticket_number::text, greatest(6, length(r.ticket_number::text)), '0'),
  r.subject, r.requester, r.type_code,
  coalesce(work.status, decision.outcome::text, CASE WHEN category.requires_admin_approval THEN 'pending_authorization' ELSE 'filed' END),
  NULL, 1, r.created_at, false, NULL,
  coalesce(m.revision, 0), coalesce(m.escalated, false), m.due_at, m.responsible_id, responsible.name,
  m.responsible_id,
  CASE WHEN decision.outcome = 'rejected' OR work.status = 'verified' THEN NULL
       WHEN m.due_at <= statement_timestamp() THEN 'overdue'
       WHEN m.due_at <= statement_timestamp() + interval '24 hours' THEN 'soon' END
FROM public.internal_requests r
JOIN public.request_types t ON t.code = r.type_code
LEFT JOIN public.request_categories category ON category.code = t.category_code
LEFT JOIN public.internal_request_decisions decision ON decision.request_id = r.id
LEFT JOIN LATERAL (
  SELECT CASE event.action WHEN 'schedule' THEN 'scheduled' WHEN 'execute' THEN 'executed' WHEN 'verify' THEN 'verified' END AS status
  FROM public.internal_request_work_events event
  WHERE event.request_id = r.id AND decision.outcome = 'approved'
  ORDER BY event.revision DESC LIMIT 1
) work ON true
LEFT JOIN public.internal_case_management m ON m.source = 'internal' AND m.case_id = r.id
LEFT JOIN public.customers responsible ON responsible.id = m.responsible_id;

COMMIT;

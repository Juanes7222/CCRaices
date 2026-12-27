BEGIN;
ALTER TABLE supplier_memberships
  ADD COLUMN permissions TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  ADD CONSTRAINT supplier_team_permissions CHECK (
    permissions <@ ARRAY['orders','requests','edit_copy','edit_details','create_product','retire_product',
      'adjust_stock','change_price','review','publish','owner']::text[]
  );

-- Retain prior portal access and move active grants to their specific membership.
UPDATE supplier_memberships m SET permissions = ARRAY['orders', 'requests'] || ARRAY(
  SELECT g.capability::text FROM catalog_grants g
  WHERE g.customer_id = m.customer_id AND g.store_id = m.store_id AND g.revoked_at IS NULL
    AND m.revoked_at IS NULL AND m.accepted_at IS NOT NULL
    AND (g.granted_at >= m.accepted_at OR g.capability IN ('review','publish'))
);
UPDATE catalog_grants g SET revoked_at = GREATEST(statement_timestamp(), g.granted_at)
WHERE revoked_at IS NULL AND EXISTS (
  SELECT 1 FROM supplier_memberships m WHERE m.customer_id = g.customer_id
    AND m.store_id = g.store_id AND m.revoked_at IS NULL AND m.accepted_at IS NOT NULL
    AND g.capability::text = ANY(m.permissions)
);

CREATE TABLE team_account_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID NOT NULL,
  membership_id UUID NOT NULL,
  target_id UUID,
  checked_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  used_at TIMESTAMPTZ(3)
);
CREATE INDEX team_account_checks_actor_id_checked_at_idx ON team_account_checks(actor_id, checked_at);
ALTER TABLE catalog_audit_events DROP CONSTRAINT catalog_audit_events_action_check,
  ADD CONSTRAINT catalog_audit_events_action_check CHECK (
    action IN ('grant','revoke','approve','decline','publish','edit_copy','create_product','edit_details',
      'change_price','adjust_stock','retire_product','team_invite','team_change','team_revoke')
  );
COMMIT;

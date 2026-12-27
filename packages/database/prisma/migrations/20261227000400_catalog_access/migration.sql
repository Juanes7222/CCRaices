BEGIN;

CREATE TYPE catalog_capability AS ENUM ('review', 'publish', 'edit_copy');

CREATE TABLE catalog_creators (
  customer_id UUID PRIMARY KEY REFERENCES customers (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE catalog_grants (
  customer_id UUID NOT NULL REFERENCES customers (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  store_id UUID NOT NULL REFERENCES stores (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  capability catalog_capability NOT NULL,
  granted_by UUID NOT NULL REFERENCES catalog_creators (customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  granted_at TIMESTAMPTZ(3) NOT NULL,
  revoked_at TIMESTAMPTZ(3),
  PRIMARY KEY (customer_id, store_id, capability),
  CHECK (revoked_at IS NULL OR revoked_at >= granted_at)
);
CREATE INDEX catalog_grants_store_id_idx ON catalog_grants (store_id);

CREATE TABLE catalog_audit_events (
  id UUID PRIMARY KEY,
  actor_id UUID NOT NULL REFERENCES customers (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  store_id UUID NOT NULL REFERENCES stores (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  action VARCHAR(30) NOT NULL CHECK (action IN ('grant', 'revoke', 'approve', 'decline', 'publish', 'edit_copy')),
  subject_id UUID NOT NULL,
  details JSONB NOT NULL CHECK (jsonb_typeof(details) = 'object'),
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX catalog_audit_events_store_id_created_at_idx ON catalog_audit_events (store_id, created_at);

COMMIT;

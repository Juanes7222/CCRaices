BEGIN;

CREATE TYPE internal_role AS ENUM ('employee', 'a1', 'a2');

CREATE TABLE internal_staff_access (
  customer_id UUID PRIMARY KEY REFERENCES customers(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  role internal_role NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  permissions TEXT[] NOT NULL DEFAULT '{}',
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  CHECK (role = 'employee' OR cardinality(permissions) = 0)
);

CREATE TABLE internal_staff_events (
  customer_id UUID NOT NULL REFERENCES internal_staff_access(customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  revision INTEGER NOT NULL,
  actor_id UUID REFERENCES customers(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  reason VARCHAR(500) NOT NULL,
  role internal_role NOT NULL,
  active BOOLEAN NOT NULL,
  permissions TEXT[] NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (customer_id, revision)
);

COMMIT;

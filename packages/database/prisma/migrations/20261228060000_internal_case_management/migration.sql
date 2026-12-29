BEGIN;

CREATE TYPE internal_case_source AS ENUM ('pqrs', 'application', 'catalog');
CREATE TYPE internal_case_action AS ENUM ('assign', 'escalate', 'deadline');

CREATE TABLE internal_case_management (
  source internal_case_source NOT NULL,
  case_id UUID NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  responsible_id UUID REFERENCES customers(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  escalated BOOLEAN NOT NULL DEFAULT false,
  due_at TIMESTAMPTZ(3),
  PRIMARY KEY (source, case_id),
  CHECK (source <> 'pqrs' OR responsible_id IS NULL)
);

CREATE TABLE internal_case_events (
  source internal_case_source NOT NULL,
  case_id UUID NOT NULL,
  revision INTEGER NOT NULL,
  action internal_case_action NOT NULL,
  actor_id UUID NOT NULL,
  actor_name VARCHAR(100) NOT NULL,
  reason VARCHAR(500) NOT NULL,
  change JSONB NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (source, case_id, revision),
  FOREIGN KEY (source, case_id) REFERENCES internal_case_management(source, case_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CHECK (source <> 'pqrs' OR action <> 'assign')
);

COMMIT;

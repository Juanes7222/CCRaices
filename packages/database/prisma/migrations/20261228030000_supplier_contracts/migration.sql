BEGIN;

CREATE TYPE supplier_contract_action AS ENUM ('reviewed', 'returned', 'accepted', 'formalized');

CREATE TABLE supplier_contract_versions (
  application_id UUID NOT NULL REFERENCES supplier_applications(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  version INTEGER NOT NULL CHECK (version > 0),
  template_version VARCHAR(40) NOT NULL,
  supplier_name VARCHAR(100) NOT NULL,
  notification_address VARCHAR(160) NOT NULL,
  paragraphs TEXT[] NOT NULL CHECK (cardinality(paragraphs) > 0),
  digest CHAR(64) NOT NULL CHECK (digest ~ '^[a-f0-9]{64}$'),
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  PRIMARY KEY (application_id, version)
);

CREATE TABLE supplier_contract_events (
  application_id UUID NOT NULL,
  version INTEGER NOT NULL,
  action supplier_contract_action NOT NULL,
  note VARCHAR(500) NOT NULL,
  actor_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (application_id, version, action),
  FOREIGN KEY (application_id, version) REFERENCES supplier_contract_versions(application_id, version)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

ALTER TABLE supplier_onboardings ADD COLUMN contract_version INTEGER,
  ADD CONSTRAINT supplier_onboardings_contract_fk FOREIGN KEY (application_id, contract_version)
    REFERENCES supplier_contract_versions(application_id, version) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT supplier_onboardings_application_contract_key UNIQUE (application_id, contract_version);

COMMIT;

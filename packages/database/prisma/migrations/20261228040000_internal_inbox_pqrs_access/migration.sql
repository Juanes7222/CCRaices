BEGIN;

ALTER TABLE pqrs_staff ADD COLUMN internal_customer_id UUID REFERENCES customers(id) ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX pqrs_staff_internal_customer_id_key ON pqrs_staff(internal_customer_id);

COMMIT;

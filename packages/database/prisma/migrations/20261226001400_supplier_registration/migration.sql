BEGIN;

CREATE TYPE "supplier_application_status" AS ENUM ('pending', 'approved', 'declined');

CREATE TABLE "supplier_applications" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "customer_id" UUID NOT NULL REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "store_id" UUID NOT NULL REFERENCES "stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "request_id" UUID NOT NULL,
    "reason" VARCHAR(500) NOT NULL CHECK (char_length(btrim("reason")) >= 10),
    "status" "supplier_application_status" NOT NULL DEFAULT 'pending',
    "decision" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMPTZ(3),
    UNIQUE ("customer_id", "request_id"),
    CHECK (("status" = 'pending' AND "reviewed_at" IS NULL AND "decision" IS NULL)
        OR ("status" = 'approved' AND "reviewed_at" IS NOT NULL AND "decision" IS NULL)
        OR ("status" = 'declined' AND "reviewed_at" IS NOT NULL
            AND "decision" IS NOT NULL AND char_length(btrim("decision")) >= 3))
);
CREATE INDEX "supplier_applications_customer_id_created_at_id_idx"
    ON "supplier_applications" ("customer_id", "created_at" DESC, "id");
CREATE INDEX "supplier_applications_store_id_idx" ON "supplier_applications" ("store_id");
CREATE UNIQUE INDEX "supplier_applications_one_pending_idx"
    ON "supplier_applications" ("customer_id") WHERE "status" = 'pending';

CREATE VIEW "supplier_store_options" WITH (security_barrier = true) AS
    SELECT "id", "slug", "name" FROM "stores" WHERE "is_published";

COMMIT;

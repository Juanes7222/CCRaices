BEGIN;

CREATE TYPE "pqrs_status" AS ENUM ('filed', 'in_review', 'resolved', 'closed');

CREATE TABLE "pqrs_cases" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "reference_number" BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE,
    "request_digest" CHAR(64) NOT NULL UNIQUE,
    "code_seed" CHAR(64) NOT NULL,
    "code_digest" CHAR(64) NOT NULL,
    "customer_id" UUID REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "order_id" UUID REFERENCES "order_confirmations"("order_id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "kind" VARCHAR(32) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "subject" VARCHAR(120) NOT NULL,
    "description" TEXT NOT NULL CHECK (char_length("description") BETWEEN 10 AND 2000),
    "requested_resolution" VARCHAR(400),
    "consent_version" VARCHAR(32) NOT NULL,
    "status" "pqrs_status" NOT NULL DEFAULT 'filed',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK ("order_id" IS NULL OR "customer_id" IS NOT NULL)
);

CREATE INDEX "pqrs_cases_customer_id_idx" ON "pqrs_cases" ("customer_id");
CREATE INDEX "pqrs_cases_order_id_idx" ON "pqrs_cases" ("order_id");

COMMIT;

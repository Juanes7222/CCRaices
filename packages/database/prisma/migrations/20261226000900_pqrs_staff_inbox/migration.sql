BEGIN;

ALTER TYPE "pqrs_status" ADD VALUE 'responded';
CREATE TYPE "pqrs_priority" AS ENUM ('low', 'normal', 'high', 'critical');

CREATE TABLE "pqrs_staff" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "name" VARCHAR(100) NOT NULL,
    "email" VARCHAR(254) NOT NULL UNIQUE,
    "password_hash" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE "pqrs_staff_sessions" (
    "token_digest" CHAR(64) PRIMARY KEY,
    "staff_id" UUID NOT NULL REFERENCES "pqrs_staff"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "expires_at" TIMESTAMPTZ(3) NOT NULL
);

CREATE INDEX "pqrs_staff_sessions_staff_id_expires_at_idx" ON "pqrs_staff_sessions" ("staff_id", "expires_at");

ALTER TABLE "pqrs_cases"
    ADD COLUMN "ticket_number" BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE,
    ADD COLUMN "priority" "pqrs_priority" NOT NULL DEFAULT 'normal',
    ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "assignee_id" UUID REFERENCES "pqrs_staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "pqrs_cases_assignee_id_idx" ON "pqrs_cases" ("assignee_id");
CREATE INDEX "pqrs_cases_priority_created_at_id_idx" ON "pqrs_cases" ("priority" DESC, "created_at", "id");

CREATE TABLE "pqrs_activities" (
    "id" UUID PRIMARY KEY,
    "case_id" UUID NOT NULL REFERENCES "pqrs_cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "actor_id" UUID NOT NULL REFERENCES "pqrs_staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "actor_name" VARCHAR(100) NOT NULL,
    "revision" INTEGER NOT NULL CHECK ("revision" > 0),
    "previous_status" "pqrs_status" NOT NULL,
    "status" "pqrs_status" NOT NULL,
    "previous_priority" "pqrs_priority" NOT NULL,
    "priority" "pqrs_priority" NOT NULL,
    "previous_assignee" VARCHAR(100),
    "assignee" VARCHAR(100),
    "assignee_id" UUID,
    "note" VARCHAR(2000) NOT NULL CHECK (char_length(btrim("note")) >= 3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE ("case_id", "revision")
);

COMMIT;

BEGIN;

CREATE TYPE "pqrs_reopen_decision" AS ENUM ('reopened', 'declined');

CREATE TABLE "pqrs_reopen_requests" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "case_id" UUID NOT NULL REFERENCES "pqrs_cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "request_key" UUID NOT NULL,
    "reason" VARCHAR(2000) NOT NULL CHECK (char_length(btrim("reason")) >= 10),
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decision" "pqrs_reopen_decision",
    "response" VARCHAR(4000),
    "decision_activity_id" UUID UNIQUE REFERENCES "pqrs_activities"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    UNIQUE ("case_id", "request_key"),
    CHECK (("decision" IS NULL AND "response" IS NULL AND "decision_activity_id" IS NULL)
        OR ("decision" IS NOT NULL AND "response" IS NOT NULL
            AND char_length(btrim("response")) >= 3 AND "decision_activity_id" IS NOT NULL))
);

CREATE INDEX "pqrs_reopen_requests_case_id_requested_at_id_idx"
    ON "pqrs_reopen_requests" ("case_id", "requested_at" DESC, "id");
CREATE UNIQUE INDEX "pqrs_reopen_requests_one_pending_idx"
    ON "pqrs_reopen_requests" ("case_id") WHERE "decision" IS NULL;

COMMIT;

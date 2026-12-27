BEGIN;

ALTER TABLE "pqrs_activities"
    ADD COLUMN "response" VARCHAR(4000),
    DROP CONSTRAINT "pqrs_activities_note_check",
    ADD CONSTRAINT "pqrs_activities_note_check"
        CHECK (char_length(btrim("note")) >= 3 OR ("note" = '' AND "response" IS NOT NULL)),
    ADD CONSTRAINT "pqrs_activities_response_check"
        CHECK ("response" IS NULL OR ("status" = 'responded' AND char_length(btrim("response")) >= 3));

COMMIT;

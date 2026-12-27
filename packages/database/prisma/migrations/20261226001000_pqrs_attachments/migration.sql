BEGIN;

CREATE TABLE "pqrs_attachments" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "case_id" UUID NOT NULL REFERENCES "pqrs_cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "position" INTEGER NOT NULL CHECK ("position" BETWEEN 0 AND 1),
    "name" VARCHAR(120) NOT NULL,
    "byte_size" INTEGER NOT NULL CHECK ("byte_size" BETWEEN 1 AND 2097152),
    "digest" CHAR(64) NOT NULL,
    "content" BYTEA NOT NULL CHECK (octet_length("content") = "byte_size"),
    UNIQUE ("case_id", "position")
);

COMMIT;

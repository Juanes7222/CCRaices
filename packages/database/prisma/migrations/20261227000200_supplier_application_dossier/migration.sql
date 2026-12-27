BEGIN;

ALTER TABLE "supplier_applications" ADD COLUMN "dossier" JSONB
  CHECK ("dossier" IS NULL OR ("store_id" IS NULL AND jsonb_typeof("dossier") = 'object'));

CREATE TABLE "supplier_application_drafts" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "customer_id" UUID NOT NULL UNIQUE REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "revision" INTEGER NOT NULL DEFAULT 1 CHECK ("revision" >= 1),
    "sections" JSONB NOT NULL CHECK (jsonb_typeof("sections") = 'object'),
    "updated_at" TIMESTAMPTZ(3) NOT NULL
);

COMMIT;

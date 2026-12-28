BEGIN;

ALTER TABLE "supplier_onboardings"
  ADD COLUMN "activated_at" TIMESTAMPTZ(3),
  ADD COLUMN "activated_by" UUID REFERENCES "customers" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD COLUMN "formalization_reference" VARCHAR(160),
  ADD CONSTRAINT "supplier_onboardings_activation_state" CHECK (
    ("activated_at" IS NULL AND "activated_by" IS NULL AND "formalization_reference" IS NULL)
    OR ("activated_at" IS NOT NULL AND "activated_at" >= "created_at")
  );

CREATE INDEX "supplier_onboardings_activated_by_idx" ON "supplier_onboardings" ("activated_by");

COMMIT;

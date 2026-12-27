BEGIN;

-- Keep historical requests, but remove the old directory-based application path.
DROP VIEW "supplier_store_options";
ALTER TABLE "supplier_applications"
  ALTER COLUMN "store_id" DROP NOT NULL,
  ADD COLUMN "business_name" VARCHAR(120),
  ADD CONSTRAINT "supplier_application_subject" CHECK (
    ("store_id" IS NOT NULL AND "business_name" IS NULL) OR
    ("store_id" IS NULL AND "business_name" IS NOT NULL AND length(btrim("business_name")) >= 2)
  );
DROP INDEX "supplier_applications_one_pending_idx";
CREATE UNIQUE INDEX "supplier_applications_one_pending_idx" ON "supplier_applications" ("customer_id")
  WHERE "store_id" IS NULL AND "status" = 'pending';

ALTER TABLE "supplier_memberships"
  DROP CONSTRAINT "supplier_memberships_pkey",
  ADD COLUMN "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ADD COLUMN "invited_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "expires_at" TIMESTAMPTZ(3),
  ADD COLUMN "accepted_at" TIMESTAMPTZ(3),
  ADD COLUMN "revoked_at" TIMESTAMPTZ(3);
-- Existing administrator grants remain active.
UPDATE "supplier_memberships" SET "accepted_at" = "invited_at", "expires_at" = "invited_at" + INTERVAL '7 days';
ALTER TABLE "supplier_memberships"
  ALTER COLUMN "expires_at" SET NOT NULL,
  ADD CONSTRAINT "supplier_invitation_dates" CHECK (
    "expires_at" > "invited_at" AND
    ("accepted_at" IS NULL OR ("accepted_at" >= "invited_at" AND "accepted_at" < "expires_at"))
  );
CREATE UNIQUE INDEX "supplier_memberships_current" ON "supplier_memberships" ("customer_id") WHERE "revoked_at" IS NULL;
CREATE INDEX "supplier_memberships_customer_id_idx" ON "supplier_memberships" ("customer_id");

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ccraices_app') THEN
    REVOKE INSERT (store_id) ON public.supplier_applications FROM ccraices_app;
  END IF;
END $$;
COMMIT;

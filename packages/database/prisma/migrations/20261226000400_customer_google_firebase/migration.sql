BEGIN;

ALTER TABLE "customers"
    ALTER COLUMN "password_hash" DROP NOT NULL,
    ADD COLUMN "google_firebase_uid" VARCHAR(128) UNIQUE,
    ADD CONSTRAINT "customers_auth_method_check"
      CHECK ("password_hash" IS NOT NULL OR "google_firebase_uid" IS NOT NULL);

COMMIT;

BEGIN;

CREATE TABLE "customers" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "email" VARCHAR(254) NOT NULL UNIQUE CHECK ("email" = lower(btrim("email"))),
    "name" VARCHAR(100) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "customer_sessions" (
    "token_digest" CHAR(64) PRIMARY KEY,
    "customer_id" UUID NOT NULL REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "expires_at" TIMESTAMPTZ(3) NOT NULL
);
CREATE INDEX "customer_sessions_customer_id_expires_at_idx" ON "customer_sessions"("customer_id", "expires_at");

CREATE TABLE "saved_customer_carts" (
    "customer_id" UUID PRIMARY KEY REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "lines" JSONB NOT NULL CHECK (jsonb_typeof("lines") = 'array'),
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE "order_confirmations"
    ADD COLUMN "customer_id" UUID REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD COLUMN "store_name_snapshot" VARCHAR(160),
    ADD CONSTRAINT "order_confirmations_customer_store_snapshot_check"
      CHECK ("customer_id" IS NULL OR "store_name_snapshot" IS NOT NULL);
CREATE INDEX "order_confirmations_customer_id_idx" ON "order_confirmations"("customer_id");

COMMIT;

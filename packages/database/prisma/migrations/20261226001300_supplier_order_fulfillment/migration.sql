BEGIN;

CREATE TABLE "supplier_memberships" (
    "customer_id" UUID PRIMARY KEY REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "store_id" UUID NOT NULL REFERENCES "stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "supplier_memberships_store_id_idx" ON "supplier_memberships" ("store_id");

CREATE TYPE "fulfillment_stage" AS ENUM ('preparing', 'ready', 'shipped');

CREATE TABLE "order_fulfillment_events" (
    "order_id" UUID NOT NULL REFERENCES "order_confirmations"("order_id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "stage" "fulfillment_stage" NOT NULL,
    "actor_id" UUID NOT NULL REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "request_id" UUID NOT NULL,
    "carrier" VARCHAR(40),
    "tracking_number" VARCHAR(80),
    "tracking_url" VARCHAR(2048),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("order_id", "stage"),
    UNIQUE ("order_id", "request_id"),
    CHECK (("stage" = 'shipped' AND "carrier" IS NOT NULL
            AND "carrier" IN ('Servientrega', 'Inter Rapidísimo', 'Coordinadora')
            AND "tracking_number" IS NOT NULL AND char_length(btrim("tracking_number")) >= 3
            AND "tracking_url" IS NOT NULL AND "tracking_url" LIKE 'https://%')
        OR ("stage" <> 'shipped' AND "carrier" IS NULL AND "tracking_number" IS NULL AND "tracking_url" IS NULL))
);
CREATE INDEX "order_fulfillment_events_actor_id_idx" ON "order_fulfillment_events" ("actor_id");

COMMIT;

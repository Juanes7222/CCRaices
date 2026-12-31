BEGIN;

CREATE TYPE "shipment_record_kind" AS ENUM ('actual_cost', 'carrier_receipt', 'delivery_evidence');

CREATE TABLE "order_shipment_records" (
    "order_id" UUID NOT NULL,
    "kind" "shipment_record_kind" NOT NULL,
    "stage" "fulfillment_stage" NOT NULL DEFAULT 'shipped',
    "actual_cost_cop" DECIMAL(12,0),
    "name" VARCHAR(120),
    "byte_size" INTEGER,
    "content" BYTEA,
    "actor_id" UUID NOT NULL REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("order_id", "kind"),
    FOREIGN KEY ("order_id", "stage") REFERENCES "order_fulfillment_events"("order_id", "stage") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "shipment_records_shipped" CHECK ("stage" = 'shipped'),
    CONSTRAINT "shipment_records_data" CHECK (
        ("kind" = 'actual_cost' AND "actual_cost_cop" IS NOT NULL AND "actual_cost_cop" BETWEEN 0 AND 999999999999
            AND "name" IS NULL AND "byte_size" IS NULL AND "content" IS NULL)
        OR ("kind" IN ('carrier_receipt', 'delivery_evidence') AND "actual_cost_cop" IS NULL
            AND "name" IS NOT NULL AND char_length(btrim("name")) > 0
            AND "byte_size" IS NOT NULL AND "byte_size" BETWEEN 1 AND 2097152
            AND "content" IS NOT NULL AND octet_length("content") = "byte_size")
    )
);

CREATE INDEX "order_shipment_records_actor_id_idx" ON "order_shipment_records" ("actor_id");

COMMIT;

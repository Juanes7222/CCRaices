BEGIN;

ALTER TYPE "fulfillment_stage" ADD VALUE 'delivered' AFTER 'shipped';

ALTER TABLE "order_fulfillment_events"
    ADD COLUMN "delivery_evidence_kind" "shipment_record_kind",
    ADD CONSTRAINT "order_fulfillment_events_delivery_evidence_fkey"
        FOREIGN KEY ("order_id", "delivery_evidence_kind") REFERENCES "order_shipment_records"("order_id", "kind")
        ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "order_fulfillment_events_requires_evidence" CHECK (
        ("stage"::text = 'delivered' AND "delivery_evidence_kind" IS NOT NULL AND "delivery_evidence_kind" = 'delivery_evidence')
        OR ("stage"::text <> 'delivered' AND "delivery_evidence_kind" IS NULL)
    );

CREATE TABLE "order_shipment_updates" (
    "order_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "stage" "fulfillment_stage" NOT NULL DEFAULT 'shipped',
    "note" VARCHAR(500) NOT NULL,
    "actor_id" UUID NOT NULL REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("order_id", "request_id"),
    FOREIGN KEY ("order_id", "stage") REFERENCES "order_fulfillment_events"("order_id", "stage") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "order_shipment_updates_shipped" CHECK ("stage" = 'shipped'),
    CONSTRAINT "order_shipment_updates_note" CHECK (char_length(btrim("note")) >= 3)
);

CREATE INDEX "order_shipment_updates_order_id_created_at_request_id_idx"
    ON "order_shipment_updates" ("order_id", "created_at", "request_id");

COMMIT;

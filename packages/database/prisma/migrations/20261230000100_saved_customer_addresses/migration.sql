BEGIN;

CREATE TABLE "saved_customer_addresses" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "customer_id" UUID NOT NULL REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "department_code" VARCHAR(2) NOT NULL,
    "municipality_code" VARCHAR(5) NOT NULL,
    "address_line" VARCHAR(160) NOT NULL,
    "address_details" VARCHAR(160) NOT NULL DEFAULT '',
    "saved_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "saved_customer_addresses_destination_key" UNIQUE (
        "customer_id", "department_code", "municipality_code", "address_line", "address_details"
    )
);

CREATE INDEX "saved_customer_addresses_customer_saved_at_idx" ON "saved_customer_addresses"("customer_id", "saved_at" DESC);

COMMIT;

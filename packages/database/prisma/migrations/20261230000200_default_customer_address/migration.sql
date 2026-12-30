BEGIN;

ALTER TABLE "saved_customer_addresses" ADD COLUMN "is_default" BOOLEAN NOT NULL DEFAULT false;

UPDATE "saved_customer_addresses" AS address
SET "is_default" = true
FROM (
    SELECT DISTINCT ON ("customer_id") "id"
    FROM "saved_customer_addresses"
    ORDER BY "customer_id", "saved_at" DESC, "id" DESC
) AS latest
WHERE address."id" = latest."id";

CREATE UNIQUE INDEX "saved_customer_addresses_one_default_idx"
    ON "saved_customer_addresses" ("customer_id") WHERE "is_default";

COMMIT;

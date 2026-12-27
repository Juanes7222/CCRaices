BEGIN;

CREATE TYPE "supplier_catalog_status" AS ENUM ('draft', 'submitted', 'approved', 'declined', 'published');

CREATE TABLE "supplier_catalog_requests" (
    "id" UUID PRIMARY KEY,
    "store_id" UUID NOT NULL REFERENCES "stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "customer_id" UUID NOT NULL REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "product_id" UUID,
    "kind" VARCHAR(6) NOT NULL,
    "status" "supplier_catalog_status" NOT NULL DEFAULT 'draft',
    "previous" JSONB,
    "proposal" JSONB NOT NULL CHECK (jsonb_typeof("proposal") = 'object'),
    "revision" INTEGER NOT NULL DEFAULT 1 CHECK ("revision" > 0),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "submitted_at" TIMESTAMPTZ(3),
    "reviewed_at" TIMESTAMPTZ(3),
    "reviewed_by" VARCHAR(160),
    "decision" VARCHAR(500),
    "published_at" TIMESTAMPTZ(3),
    "published_by" VARCHAR(160),
    FOREIGN KEY ("product_id", "store_id") REFERENCES "products"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CHECK (("kind" = 'SOL-01' AND "product_id" IS NULL AND "previous" IS NULL)
        OR ("kind" IN ('SOL-02', 'SOL-03', 'SOL-04', 'SOL-13') AND "product_id" IS NOT NULL
            AND "previous" IS NOT NULL AND jsonb_typeof("previous") = 'object')),
    CHECK (("status" = 'draft') = ("submitted_at" IS NULL)),
    CHECK (("status" IN ('approved', 'declined', 'published')) = ("reviewed_at" IS NOT NULL AND "reviewed_by" IS NOT NULL)),
    CHECK ("status" <> 'declined' OR "decision" IS NOT NULL),
    CHECK (("status" = 'published') = ("published_at" IS NOT NULL AND "published_by" IS NOT NULL))
);

CREATE INDEX "supplier_catalog_requests_store_id_updated_at_id_idx"
    ON "supplier_catalog_requests" ("store_id", "updated_at" DESC, "id");
CREATE INDEX "supplier_catalog_requests_customer_id_idx" ON "supplier_catalog_requests" ("customer_id");
CREATE INDEX "supplier_catalog_requests_product_id_store_id_idx" ON "supplier_catalog_requests" ("product_id", "store_id");

CREATE VIEW "supplier_product_baseline" WITH (security_barrier = true) AS
SELECT p."store_id", p."product_id", p."product_version_id", p."sku", p."name", p."description",
    p."category", p."price_cop"::text AS "price_cop", p."available_stock",
    COALESCE(i."on_hand", 0) AS "on_hand"
FROM "public_catalog_projection" AS p
LEFT JOIN "inventory" AS i ON i."product_id" = p."product_id";

COMMIT;

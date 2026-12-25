BEGIN;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "ProductVersionStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "request_categories" (
    "code" VARCHAR(3) NOT NULL,
    "requires_admin_approval" BOOLEAN NOT NULL,

    CONSTRAINT "request_categories_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "request_types" (
    "code" VARCHAR(6) NOT NULL,
    "name" VARCHAR(160),
    "category_code" VARCHAR(3),

    CONSTRAINT "request_types_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "employee_permission_definitions" (
    "code" VARCHAR(24) NOT NULL,

    CONSTRAINT "employee_permission_definitions_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "stores" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(64) NOT NULL,
    "unit_number" VARCHAR(12) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "category" VARCHAR(100) NOT NULL,
    "theme_color" VARCHAR(7) NOT NULL,
    "facade_image_key" TEXT,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_media" (
    "store_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "asset_key" TEXT NOT NULL,

    CONSTRAINT "store_media_pkey" PRIMARY KEY ("store_id","position")
);

-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "store_id" UUID NOT NULL,
    "sku" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "product_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "ProductVersionStatus" NOT NULL DEFAULT 'DRAFT',
    "name" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "image_key" TEXT,
    "price_cop" DECIMAL(14,2) NOT NULL,
    "weight_kg" DECIMAL(10,3),
    "packed_weight_kg" DECIMAL(10,3),
    "packed_length_cm" DECIMAL(10,3),
    "packed_width_cm" DECIMAL(10,3),
    "packed_height_cm" DECIMAL(10,3),
    "weight_source" TEXT,
    "weight_verified_at" TIMESTAMPTZ(3),
    "published_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_version_variants" (
    "product_version_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "label" VARCHAR(80) NOT NULL,
    "color" VARCHAR(80),

    CONSTRAINT "product_version_variants_pkey" PRIMARY KEY ("product_version_id","position")
);

-- CreateTable
CREATE TABLE "inventory" (
    "product_id" UUID NOT NULL,
    "on_hand" INTEGER NOT NULL DEFAULT 0,
    "reserved" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_pkey" PRIMARY KEY ("product_id")
);

-- CreateTable
CREATE TABLE "carts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "store_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "carts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cart_lines" (
    "cart_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "cart_lines_pkey" PRIMARY KEY ("cart_id","product_id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "store_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_lines" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "product_version_id" UUID NOT NULL,
    "sku_snapshot" VARCHAR(64) NOT NULL,
    "name_snapshot" VARCHAR(160) NOT NULL,
    "unit_price_cop" DECIMAL(14,2) NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "order_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "request_types_category_code_idx" ON "request_types"("category_code");

-- CreateIndex
CREATE UNIQUE INDEX "stores_slug_key" ON "stores"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "stores_unit_number_key" ON "stores"("unit_number");

-- CreateIndex
CREATE UNIQUE INDEX "products_sku_key" ON "products"("sku");

-- CreateIndex
CREATE INDEX "products_store_id_idx" ON "products"("store_id");

-- CreateIndex
CREATE UNIQUE INDEX "products_id_store_id_key" ON "products"("id", "store_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_versions_product_id_version_key" ON "product_versions"("product_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "product_versions_id_product_id_key" ON "product_versions"("id", "product_id");

-- CreateIndex
CREATE INDEX "carts_store_id_idx" ON "carts"("store_id");

-- CreateIndex
CREATE UNIQUE INDEX "carts_id_store_id_key" ON "carts"("id", "store_id");

-- CreateIndex
CREATE INDEX "cart_lines_product_id_store_id_idx" ON "cart_lines"("product_id", "store_id");

-- CreateIndex
CREATE INDEX "orders_store_id_created_at_idx" ON "orders"("store_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "orders_id_store_id_key" ON "orders"("id", "store_id");

-- CreateIndex
CREATE INDEX "order_lines_order_id_store_id_idx" ON "order_lines"("order_id", "store_id");

-- CreateIndex
CREATE INDEX "order_lines_product_id_store_id_idx" ON "order_lines"("product_id", "store_id");

-- CreateIndex
CREATE INDEX "order_lines_product_version_id_product_id_idx" ON "order_lines"("product_version_id", "product_id");

-- AddForeignKey
ALTER TABLE "request_types" ADD CONSTRAINT "request_types_category_code_fkey" FOREIGN KEY ("category_code") REFERENCES "request_categories"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_media" ADD CONSTRAINT "store_media_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_versions" ADD CONSTRAINT "product_versions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_version_variants" ADD CONSTRAINT "product_version_variants_product_version_id_fkey" FOREIGN KEY ("product_version_id") REFERENCES "product_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "carts" ADD CONSTRAINT "carts_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_lines" ADD CONSTRAINT "cart_lines_cart_id_store_id_fkey" FOREIGN KEY ("cart_id", "store_id") REFERENCES "carts"("id", "store_id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cart_lines" ADD CONSTRAINT "cart_lines_product_id_store_id_fkey" FOREIGN KEY ("product_id", "store_id") REFERENCES "products"("id", "store_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_order_id_store_id_fkey" FOREIGN KEY ("order_id", "store_id") REFERENCES "orders"("id", "store_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_product_id_store_id_fkey" FOREIGN KEY ("product_id", "store_id") REFERENCES "products"("id", "store_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_product_version_id_product_id_fkey" FOREIGN KEY ("product_version_id", "product_id") REFERENCES "product_versions"("id", "product_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "stores" ADD CONSTRAINT "stores_theme_color_check"
    CHECK ("theme_color" ~ '^#[0-9a-fA-F]{6}$');

ALTER TABLE "store_media" ADD CONSTRAINT "store_media_position_check" CHECK ("position" > 0);

ALTER TABLE "product_versions"
    ADD CONSTRAINT "product_versions_number_check" CHECK ("version" > 0),
    ADD CONSTRAINT "product_versions_price_check" CHECK ("price_cop" >= 0 AND "price_cop" <> 'NaN'::numeric),
    ADD CONSTRAINT "product_versions_weights_check" CHECK (
        ("weight_kg" IS NULL OR ("weight_kg" > 0 AND "weight_kg" <> 'NaN'::numeric))
        AND ("packed_weight_kg" IS NULL OR ("packed_weight_kg" > 0 AND "packed_weight_kg" <> 'NaN'::numeric))
        AND ("packed_weight_kg" IS NULL OR "weight_kg" IS NULL OR "packed_weight_kg" >= "weight_kg")
    ),
    ADD CONSTRAINT "product_versions_dimensions_check" CHECK (
        ("packed_length_cm" IS NULL OR ("packed_length_cm" > 0 AND "packed_length_cm" <> 'NaN'::numeric))
        AND ("packed_width_cm" IS NULL OR ("packed_width_cm" > 0 AND "packed_width_cm" <> 'NaN'::numeric))
        AND ("packed_height_cm" IS NULL OR ("packed_height_cm" > 0 AND "packed_height_cm" <> 'NaN'::numeric))
    ),
    ADD CONSTRAINT "product_versions_weight_verification_check" CHECK (
        "weight_verified_at" IS NULL OR (
            "weight_kg" IS NOT NULL AND "packed_weight_kg" IS NOT NULL
            AND NULLIF(btrim("weight_source"), '') IS NOT NULL
        )
    ),
    ADD CONSTRAINT "product_versions_publication_check" CHECK (
        "status" <> 'PUBLISHED' OR "published_at" IS NOT NULL
    );

CREATE UNIQUE INDEX "product_versions_one_published_per_product_idx"
    ON "product_versions" ("product_id") WHERE "status" = 'PUBLISHED';

ALTER TABLE "product_version_variants" ADD CONSTRAINT "product_version_variants_position_check"
    CHECK ("position" > 0);

ALTER TABLE "inventory" ADD CONSTRAINT "inventory_quantities_check"
    CHECK ("on_hand" >= 0 AND "reserved" >= 0 AND "reserved" <= "on_hand");

ALTER TABLE "cart_lines" ADD CONSTRAINT "cart_lines_quantity_check" CHECK ("quantity" > 0);

ALTER TABLE "order_lines"
    ADD CONSTRAINT "order_lines_quantity_check" CHECK ("quantity" > 0),
    ADD CONSTRAINT "order_lines_price_check" CHECK ("unit_price_cop" >= 0 AND "unit_price_cop" <> 'NaN'::numeric);

CREATE FUNCTION "reject_order_line_changes"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Order line snapshots are immutable' USING ERRCODE = '23514';
END;
$$;

CREATE TRIGGER "order_lines_immutable"
    BEFORE UPDATE OR DELETE ON "order_lines"
    FOR EACH ROW EXECUTE FUNCTION "reject_order_line_changes"();

CREATE VIEW "public_catalog_projection" WITH (security_barrier = true) AS
SELECT
    s."slug" AS "store_slug",
    p."sku",
    v."name",
    v."price_cop",
    v."weight_kg",
    v."packed_weight_kg",
    COALESCE((
        SELECT jsonb_agg(jsonb_build_object('label', variant."label", 'color', variant."color") ORDER BY variant."position")
        FROM "product_version_variants" AS variant
        WHERE variant."product_version_id" = v."id"
    ), '[]'::jsonb) AS "variants"
FROM "stores" AS s
JOIN "products" AS p ON p."store_id" = s."id"
JOIN "product_versions" AS v ON v."product_id" = p."id"
WHERE s."is_published" AND v."status" = 'PUBLISHED';

COMMIT;

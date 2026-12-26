BEGIN;

ALTER TABLE "stores"
    ADD COLUMN "description" TEXT,
    ADD COLUMN "story_title" TEXT,
    ADD COLUMN "story_text" TEXT;

ALTER TABLE "product_versions"
    ADD COLUMN "category" VARCHAR(100),
    ADD COLUMN "display_color" VARCHAR(80),
    ADD COLUMN "lead_time" VARCHAR(80);

CREATE VIEW "public_store_projection" WITH (security_barrier = true) AS
SELECT "slug", "unit_number", "name", "category", "theme_color", "facade_image_key",
       "description", "story_title", "story_text"
FROM "stores"
WHERE "is_published";

CREATE OR REPLACE VIEW "public_catalog_projection" WITH (security_barrier = true) AS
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
    ), '[]'::jsonb) AS "variants",
    v."description",
    v."category",
    v."display_color",
    v."lead_time",
    v."image_key",
    COALESCE(i."on_hand" - i."reserved", 0) AS "available_stock"
FROM "stores" AS s
JOIN "products" AS p ON p."store_id" = s."id"
JOIN "product_versions" AS v ON v."product_id" = p."id"
LEFT JOIN "inventory" AS i ON i."product_id" = p."id"
WHERE s."is_published" AND v."status" = 'PUBLISHED';

COMMIT;

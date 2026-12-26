BEGIN;

ALTER TABLE "order_lines" ADD COLUMN "variant_snapshot" VARCHAR(80);

CREATE TABLE "order_confirmations" (
    "order_id" UUID PRIMARY KEY REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "shipping_quote_id" UUID NOT NULL UNIQUE REFERENCES "shipping_quotes"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "address_line" VARCHAR(160) NOT NULL CHECK (length(btrim("address_line")) >= 6),
    "address_details" VARCHAR(160),
    "terms_version" VARCHAR(32) NOT NULL,
    "stock_hold_until" TIMESTAMPTZ(3) NOT NULL
);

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
    GREATEST(COALESCE(i."on_hand" - i."reserved", 0) - COALESCE(holds."quantity", 0), 0)::integer AS "available_stock",
    s."id" AS "store_id",
    p."id" AS "product_id",
    v."id" AS "product_version_id"
FROM "stores" AS s
JOIN "products" AS p ON p."store_id" = s."id"
JOIN "product_versions" AS v ON v."product_id" = p."id"
LEFT JOIN "inventory" AS i ON i."product_id" = p."id"
LEFT JOIN LATERAL (
    SELECT SUM(ol."quantity") AS "quantity"
    FROM "order_lines" AS ol
    JOIN "order_confirmations" AS oc ON oc."order_id" = ol."order_id"
    WHERE ol."product_id" = p."id" AND oc."stock_hold_until" > CURRENT_TIMESTAMP
) AS holds ON TRUE
WHERE s."is_published" AND v."status" = 'PUBLISHED';

COMMIT;

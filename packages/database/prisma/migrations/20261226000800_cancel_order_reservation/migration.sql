BEGIN;

CREATE TABLE "order_cancellations" (
    "order_id" UUID PRIMARY KEY REFERENCES "order_confirmations"("order_id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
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
    LEFT JOIN "simulated_payments" AS terminal
      ON terminal."order_id" = oc."order_id" AND terminal."outcome" IN ('approved', 'expired')
    WHERE ol."product_id" = p."id"
      AND NOT EXISTS (SELECT 1 FROM "order_cancellations" AS c WHERE c."order_id" = oc."order_id")
      AND (terminal."outcome" = 'approved'
        OR (terminal."order_id" IS NULL AND oc."stock_hold_until" > statement_timestamp()))
) AS holds ON TRUE
WHERE s."is_published" AND v."status" = 'PUBLISHED';

COMMIT;

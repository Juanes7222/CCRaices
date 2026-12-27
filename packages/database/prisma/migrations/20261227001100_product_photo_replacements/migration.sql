BEGIN;

CREATE OR REPLACE VIEW supplier_product_baseline WITH (security_barrier = true) AS
SELECT p.store_id, p.product_id, p.product_version_id, p.sku, p.name, p.description,
    p.category, p.price_cop::text AS price_cop, p.available_stock,
    COALESCE(i.on_hand, 0) AS on_hand, p.image_key
FROM public_catalog_projection p
LEFT JOIN inventory i ON i.product_id = p.product_id;

CREATE OR REPLACE VIEW public_product_photos WITH (security_barrier = true) AS
SELECT photo.id, photo.content, photo.thumbnail
FROM product_photos photo
JOIN supplier_catalog_requests r ON r.id = photo.request_id
WHERE r.status IN ('applied', 'published') AND r.kind IN ('SOL-01', 'SOL-02')
  AND EXISTS (
    SELECT 1 FROM public_catalog_projection p
    WHERE p.store_id = r.store_id AND p.image_key = 'media/productos/' || photo.id::text
      AND (r.kind = 'SOL-01' OR p.product_id = r.product_id)
  );

COMMIT;

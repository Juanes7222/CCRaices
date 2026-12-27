BEGIN;

CREATE TABLE product_photos (
  id uuid PRIMARY KEY,
  request_id uuid NOT NULL UNIQUE REFERENCES supplier_catalog_requests(id) ON DELETE CASCADE ON UPDATE CASCADE,
  content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 2097152),
  thumbnail bytea NOT NULL CHECK (octet_length(thumbnail) BETWEEN 1 AND 524288)
);

CREATE VIEW public_product_photos WITH (security_barrier = true) AS
SELECT photo.id, photo.content, photo.thumbnail
FROM product_photos photo
JOIN supplier_catalog_requests r ON r.id = photo.request_id
WHERE r.status IN ('applied', 'published') AND r.kind = 'SOL-01'
  AND EXISTS (
    SELECT 1 FROM public_catalog_projection p
    WHERE p.store_id = r.store_id AND p.image_key = 'media/productos/' || photo.id::text
  );

COMMIT;

BEGIN;

CREATE TABLE product_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES stores(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  name VARCHAR(100) NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 100),
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Match common variations in Spanish without folding ñ into n.
CREATE FUNCTION public.category_key(text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT translate(lower(btrim(regexp_replace(normalize($1, NFC), '[[:space:]]+', ' ', 'g'))),
                   'áéíóúü', 'aeiouu')
$$;
CREATE UNIQUE INDEX product_categories_store_name_key ON product_categories (store_id, public.category_key(name));

-- Prefer the spelling already shown on the storefront over an old proposal.
WITH existing AS (
  SELECT p.store_id, v.category AS name, CASE WHEN v.status = 'PUBLISHED' THEN 0 ELSE 1 END AS priority
    FROM product_versions v JOIN products p ON p.id = v.product_id
  UNION ALL
  SELECT store_id, proposal->>'category', 2 FROM supplier_catalog_requests
    WHERE kind IN ('SOL-01','SOL-02') AND status IN ('draft','submitted','approved')
), cleaned AS (
  SELECT store_id, btrim(regexp_replace(normalize(name, NFC), '[[:space:]]+', ' ', 'g')) AS name, priority FROM existing
)
INSERT INTO product_categories (store_id, name)
SELECT DISTINCT ON (store_id, public.category_key(name)) store_id, name
FROM cleaned WHERE char_length(name) BETWEEN 2 AND 100
ORDER BY store_id, public.category_key(name), priority, name;

-- Retain the original text on historical versions and order snapshots.
ALTER TABLE product_versions ADD COLUMN category_id UUID REFERENCES product_categories(id) ON DELETE RESTRICT ON UPDATE CASCADE;
UPDATE product_versions v SET category_id = c.id
FROM products p JOIN product_categories c ON p.store_id = c.store_id
WHERE v.product_id = p.id AND public.category_key(v.category) = public.category_key(c.name);
CREATE INDEX product_versions_category_id_idx ON product_versions(category_id);
COMMIT;

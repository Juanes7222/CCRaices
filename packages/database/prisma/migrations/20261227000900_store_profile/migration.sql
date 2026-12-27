BEGIN;

ALTER TABLE stores ADD COLUMN profile_revision INTEGER NOT NULL DEFAULT 1 CHECK (profile_revision > 0);

CREATE TABLE store_profile_photos (
  store_id UUID PRIMARY KEY REFERENCES stores(id) ON DELETE CASCADE ON UPDATE CASCADE,
  id UUID NOT NULL UNIQUE,
  content BYTEA NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 2097152)
);

CREATE VIEW public_store_profile_photos WITH (security_barrier = true) AS
SELECT photo.id, photo.content
FROM store_profile_photos photo JOIN stores store ON store.id = photo.store_id
WHERE store.is_published;

CREATE OR REPLACE VIEW public_store_projection WITH (security_barrier = true) AS
SELECT s.slug, s.unit_number, s.name, s.category, s.theme_color,
       COALESCE('media/tiendas/' || photo.id::text, s.facade_image_key)::text AS facade_image_key,
       s.description, s.story_title, s.story_text
FROM stores s LEFT JOIN store_profile_photos photo ON photo.store_id = s.id
WHERE s.is_published;

ALTER TABLE catalog_audit_events DROP CONSTRAINT catalog_audit_events_action_check,
  ADD CONSTRAINT catalog_audit_events_action_check CHECK (
    action IN ('grant','revoke','approve','decline','publish','edit_copy','create_product','edit_details',
      'change_price','adjust_stock','retire_product','team_invite','team_change','team_revoke','store_profile_change')
  );

COMMIT;

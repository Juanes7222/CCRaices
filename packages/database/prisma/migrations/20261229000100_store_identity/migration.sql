BEGIN;

ALTER TABLE stores
  ADD COLUMN cover_color varchar(7) CHECK (cover_color ~ '^#[0-9a-fA-F]{6}$'),
  ADD COLUMN stamp_color varchar(7) CHECK (stamp_color ~ '^#[0-9a-fA-F]{6}$'),
  ADD COLUMN stamp varchar(24) NOT NULL DEFAULT 'initial'
    CHECK (stamp IN ('initial','none','logo','bag','shoe','yarn','dress','weave','hoop','shirt','flower','coffee','pot')),
  ADD COLUMN focus_x smallint NOT NULL DEFAULT 50 CHECK (focus_x BETWEEN 0 AND 100),
  ADD COLUMN focus_y smallint NOT NULL DEFAULT 46 CHECK (focus_y BETWEEN 0 AND 100);

-- Keep the original art direction of the seven demo facades on upgrade.
UPDATE stores s SET stamp = preset.icon, focus_x = preset.x, focus_y = preset.y
FROM (VALUES ('ruben','bag',74,13), ('luis','shoe',50,46), ('laura','yarn',50,46),
             ('dana','dress',50,46), ('rosa','weave',50,46), ('juan','hoop',50,29),
             ('camilo','shirt',50,46)) AS preset(slug,icon,x,y)
WHERE s.slug = preset.slug AND s.facade_image_key = 'imagenes/fachadas/' || preset.slug || '.webp';

CREATE TABLE store_logos (
  store_id UUID PRIMARY KEY REFERENCES stores(id) ON DELETE CASCADE ON UPDATE CASCADE,
  id UUID NOT NULL UNIQUE,
  content BYTEA NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 524288)
);

CREATE OR REPLACE VIEW public_store_profile_photos WITH (security_barrier = true) AS
SELECT photo.id, photo.content FROM store_profile_photos photo JOIN stores s ON s.id = photo.store_id
WHERE s.is_published
UNION ALL
SELECT logo.id, logo.content FROM store_logos logo JOIN stores s ON s.id = logo.store_id
WHERE s.is_published AND s.stamp = 'logo';

CREATE OR REPLACE VIEW public_store_projection WITH (security_barrier = true) AS
SELECT s.slug, s.unit_number, s.name, s.category, s.theme_color,
       COALESCE('media/tiendas/' || photo.id::text, s.facade_image_key)::text AS facade_image_key,
       s.description, s.story_title, s.story_text,
       s.cover_color, s.stamp_color, s.stamp, s.focus_x, s.focus_y,
       'media/tiendas/' || logo.id::text AS logo_key
FROM stores s LEFT JOIN store_profile_photos photo ON photo.store_id = s.id
LEFT JOIN store_logos logo ON logo.store_id = s.id AND s.stamp = 'logo'
WHERE s.is_published;

COMMIT;

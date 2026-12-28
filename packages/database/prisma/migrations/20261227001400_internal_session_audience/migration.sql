ALTER TABLE public.customer_sessions
  ADD COLUMN audience varchar(16) NOT NULL DEFAULT 'storefront'
  CHECK (audience IN ('storefront', 'internal'));

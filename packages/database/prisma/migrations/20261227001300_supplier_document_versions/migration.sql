BEGIN;

CREATE TYPE public.supplier_document_status AS ENUM ('pending', 'accepted', 'correction');

CREATE TABLE public.supplier_document_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES public.supplier_applications(id) ON DELETE CASCADE ON UPDATE CASCADE,
  kind varchar(24) NOT NULL CHECK (kind IN ('identity', 'tax_registration', 'trade_registry')),
  version integer NOT NULL CHECK (version >= 1),
  name varchar(120) NOT NULL CHECK (char_length(btrim(name)) >= 1),
  byte_size integer NOT NULL CHECK (byte_size BETWEEN 1 AND 2097152),
  content bytea NOT NULL CHECK (octet_length(content) = byte_size),
  status public.supplier_document_status NOT NULL DEFAULT 'pending',
  uploaded_at timestamptz(3) NOT NULL DEFAULT now(),
  reviewed_at timestamptz(3),
  reviewed_by uuid REFERENCES public.customers(id) ON DELETE SET NULL ON UPDATE CASCADE,
  reason varchar(500),
  UNIQUE (application_id, kind, version),
  CONSTRAINT supplier_document_review_state CHECK (
    (status = 'pending' AND reviewed_at IS NULL AND reviewed_by IS NULL AND reason IS NULL)
    OR (status = 'accepted' AND reviewed_at >= uploaded_at AND reviewed_at IS NOT NULL AND reason IS NULL)
    OR (status = 'correction' AND reviewed_at >= uploaded_at AND reviewed_at IS NOT NULL
        AND reason IS NOT NULL AND char_length(btrim(reason)) >= 3)
  )
);

CREATE INDEX supplier_document_versions_reviewed_by_idx ON public.supplier_document_versions (reviewed_by);

COMMIT;

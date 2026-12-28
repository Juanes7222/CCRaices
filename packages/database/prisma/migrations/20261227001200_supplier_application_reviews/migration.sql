BEGIN;

ALTER TABLE public.supplier_applications
  DROP CONSTRAINT supplier_applications_check,
  ADD COLUMN reviewed_by uuid REFERENCES public.customers(id) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT supplier_application_review_state CHECK (
    (status = 'pending' AND reviewed_at IS NULL AND reviewed_by IS NULL AND decision IS NULL)
    OR (
      status IN ('approved', 'declined') AND reviewed_at IS NOT NULL
      AND ((decision IS NOT NULL AND char_length(btrim(decision)) >= 3)
        OR (status = 'approved' AND reviewed_by IS NULL AND decision IS NULL))
    )
  ),
  ADD CONSTRAINT supplier_application_distinct_reviewer CHECK (reviewed_by <> customer_id);

COMMIT;

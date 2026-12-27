BEGIN;
-- A direct change can finish a saved draft or an outstanding submission.
-- It has a publisher but never a fabricated reviewer or review date.
ALTER TABLE supplier_catalog_requests
  DROP CONSTRAINT supplier_catalog_requests_check1,
  DROP CONSTRAINT supplier_catalog_requests_check4,
  ADD CONSTRAINT catalog_submission_date CHECK (
    status = 'applied' OR (status = 'draft') = (submitted_at IS NULL)
  ),
  ADD CONSTRAINT catalog_publication_date CHECK (
    (status IN ('published', 'applied')) = (published_at IS NOT NULL AND published_by IS NOT NULL)
  ),
  ADD CONSTRAINT catalog_direct_author CHECK (
    status <> 'applied' OR (reviewed_at IS NULL AND reviewed_by IS NULL AND published_by = customer_id::text)
  );

ALTER TABLE catalog_audit_events
  DROP CONSTRAINT catalog_audit_events_action_check,
  ADD CONSTRAINT catalog_audit_events_action_check CHECK (
    action IN ('grant', 'revoke', 'approve', 'decline', 'publish', 'edit_copy',
      'create_product', 'edit_details', 'change_price', 'adjust_stock', 'retire_product')
  );
COMMIT;

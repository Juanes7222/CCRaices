const { randomBytes } = require("node:crypto");
const { appendFileSync, readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { parseEnv } = require("node:util");

async function provisionCatalogAdmin(db, databaseUrl) {
  const envPath = resolve(__dirname, "../../../.env.local");
  const key = "CATALOG_ADMIN_DATABASE_URL";
  const role = "ccraices_catalog_admin";

  await db.query("BEGIN");
  try {
    await db.query("SELECT pg_advisory_xact_lock(20261227, 4)");
    const env = parseEnv(readFileSync(envPath, "utf8"));
    const url = env[key] ? new URL(env[key]) : new URL(databaseUrl);
    if (!env[key]) {
      url.username = role;
      url.password = randomBytes(24).toString("hex");
    }
    if (url.username !== role || url.host !== databaseUrl.host || url.pathname !== databaseUrl.pathname
      || url.protocol !== databaseUrl.protocol || url.search || url.hash || !/^[a-f0-9]{48}$/.test(url.password)) {
      throw new Error("Revisa CATALOG_ADMIN_DATABASE_URL en la configuración local.");
    }
    await db.query(`DO $$
      BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'ccraices_catalog_admin') THEN
          CREATE ROLE ccraices_catalog_admin LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
        END IF;
      END $$`);
    const { rows: [{ ddl }] } = await db.query(
      "SELECT format('ALTER ROLE ccraices_catalog_admin PASSWORD %L', $1::text) AS ddl", [url.password],
    );
    await db.query(ddl);
    await db.query(`
      GRANT CONNECT ON DATABASE ccraices_demo TO ccraices_catalog_admin;
      GRANT USAGE ON SCHEMA public TO ccraices_catalog_admin;
      GRANT SELECT (id, name, email, google_firebase_uid) ON public.customers TO ccraices_catalog_admin;
      GRANT SELECT, INSERT (customer_id, role, active, permissions, revision), UPDATE (active, permissions, revision)
        ON public.internal_staff_access TO ccraices_catalog_admin;
      GRANT SELECT, INSERT ON public.internal_staff_events TO ccraices_catalog_admin;
      GRANT SELECT, INSERT, UPDATE (revision, responsible_id, escalated, due_at)
        ON public.internal_case_management TO ccraices_catalog_admin;
      GRANT SELECT, INSERT ON public.internal_case_events TO ccraices_catalog_admin;
      GRANT SELECT ON public.internal_case_projection, public.internal_case_notice_feed TO ccraices_catalog_admin;
      GRANT SELECT ON public.internal_return_submissions, public.internal_return_evidence TO ccraices_catalog_admin;
      GRANT SELECT ON public.request_types, public.request_categories TO ccraices_catalog_admin;
      GRANT SELECT, INSERT ON public.internal_requests, public.internal_request_evidence TO ccraices_catalog_admin;
      GRANT SELECT, INSERT ON public.internal_request_decisions TO ccraices_catalog_admin;
      GRANT SELECT, INSERT ON public.internal_request_work_events TO ccraices_catalog_admin;
      GRANT USAGE ON SEQUENCE public.internal_requests_number_seq, public.internal_requests_ticket_number_seq TO ccraices_catalog_admin;
      GRANT INSERT (recipient_id, source, case_id, kind) ON public.internal_case_notices TO ccraices_catalog_admin;
      GRANT SELECT, INSERT (recipient_id, notice_key) ON public.internal_case_notice_reads TO ccraices_catalog_admin;
      GRANT SELECT (id, slug, name, is_published, unit_number, category, description, story_title,
        story_text, facade_image_key, profile_revision, updated_at, theme_color, cover_color, stamp_color, stamp, focus_x, focus_y),
        INSERT (id, slug, unit_number, name, category, theme_color, is_published, updated_at),
        UPDATE (name, category, description, story_title, story_text, profile_revision, updated_at, is_published,
          theme_color, cover_color, stamp_color, stamp, focus_x, focus_y)
        ON public.stores TO ccraices_catalog_admin;
      GRANT SELECT, INSERT, UPDATE (id, content), DELETE ON public.store_profile_photos TO ccraices_catalog_admin;
      GRANT SELECT, INSERT, UPDATE (id, content), DELETE ON public.store_logos TO ccraices_catalog_admin;
      GRANT SELECT ON public.catalog_creators, public.supplier_memberships, public.supplier_product_baseline TO ccraices_catalog_admin;
      GRANT INSERT (id, customer_id, store_id, invited_at, expires_at, permissions, accepted_at),
        UPDATE (permissions, revision, revoked_at) ON public.supplier_memberships TO ccraices_catalog_admin;
      GRANT SELECT, INSERT, DELETE, UPDATE (used_at) ON public.team_account_checks TO ccraices_catalog_admin;
      REVOKE INSERT, UPDATE (granted_at, granted_by, revoked_at) ON public.catalog_grants FROM ccraices_catalog_admin;
      GRANT SELECT ON public.catalog_grants TO ccraices_catalog_admin;
      GRANT INSERT ON public.catalog_audit_events TO ccraices_catalog_admin;
      GRANT SELECT (id, customer_id, store_id, business_name, reason, dossier, status, decision, created_at, reviewed_at, reviewed_by),
        UPDATE (status, decision, reviewed_at, reviewed_by) ON public.supplier_applications TO ccraices_catalog_admin;
      GRANT SELECT, UPDATE (status, reviewed_at, reviewed_by, reason)
        ON public.supplier_document_versions TO ccraices_catalog_admin;
      GRANT SELECT, INSERT, UPDATE (activated_at, activated_by, formalization_reference, contract_version)
        ON public.supplier_onboardings TO ccraices_catalog_admin;
      GRANT SELECT, INSERT ON public.supplier_contract_versions, public.supplier_contract_events TO ccraices_catalog_admin;
      GRANT SELECT ON public.supplier_catalog_requests, public.product_categories TO ccraices_catalog_admin;
      GRANT SELECT (id, name, active, internal_customer_id) ON public.pqrs_staff TO ccraices_catalog_admin;
      GRANT SELECT (id, reference_number, ticket_number, subject, kind, status, priority, assignee_id, created_at, revision,
        customer_id, order_id, order_line_id),
        UPDATE (assignee_id, revision, status)
        ON public.pqrs_cases TO ccraices_catalog_admin;
      GRANT SELECT (id, case_id, actor_id, actor_name, revision, previous_status, status, previous_priority, priority,
        previous_assignee, assignee, assignee_id, note, created_at, response, return_outcome),
        INSERT (id, case_id, actor_id, actor_name, revision, previous_status, status, previous_priority, priority,
          previous_assignee, assignee, assignee_id, note, created_at, response, return_outcome)
        ON public.pqrs_activities TO ccraices_catalog_admin;
      GRANT SELECT (case_id, decision) ON public.pqrs_reopen_requests TO ccraices_catalog_admin;
      GRANT SELECT, INSERT ON public.pqrs_return_progress TO ccraices_catalog_admin;
      GRANT SELECT, INSERT (id, request_id, content, thumbnail) ON public.product_photos TO ccraices_catalog_admin;
      GRANT INSERT (id, customer_id, store_id, product_id, kind, previous, proposal, status, published_at, published_by, updated_at)
        ON public.supplier_catalog_requests TO ccraices_catalog_admin;
      GRANT UPDATE (status, reviewed_at, reviewed_by, decision, published_at, published_by, updated_at)
        ON public.supplier_catalog_requests TO ccraices_catalog_admin;
      GRANT SELECT, INSERT ON public.products, public.product_versions, public.product_version_variants, public.inventory
        TO ccraices_catalog_admin;
      GRANT UPDATE (status, updated_at) ON public.product_versions TO ccraices_catalog_admin;
      GRANT UPDATE (on_hand, updated_at) ON public.inventory TO ccraices_catalog_admin;
    `);
    if (!env[key]) appendFileSync(envPath, "\n" + key + "=" + url.href + "\n", { encoding: "utf8", mode: 0o600 });
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  }
}

module.exports = { provisionCatalogAdmin };

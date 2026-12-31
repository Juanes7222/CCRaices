const { spawnSync } = require("node:child_process");
const { dirname, resolve } = require("node:path");
const { config } = require("dotenv");
const { Client } = require("pg");
const { provisionCatalogAdmin } = require("./catalog-admin-role.cjs");

const demoDatabase = "ccraices_demo";

function deployMigrations(url) {
  const manifestPath = require.resolve("prisma/package.json");
  const cliPath = resolve(dirname(manifestPath), require(manifestPath).bin.prisma);
  const result = spawnSync(process.execPath, [cliPath, "migrate", "deploy"], {
    cwd: resolve(__dirname, ".."),
    env: { ...process.env, PRISMA_DATABASE_URL: url.href },
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error("Falló Prisma migrate deploy.");
}

async function grantCatalogRead(client) {
  await client.query(
    "GRANT SELECT ON public.public_catalog_projection, public.public_store_projection, public.public_store_profile_photos, public.public_product_photos TO ccraices_app",
  );
}

async function grantOrderNotices(client) {
  await client.query("GRANT SELECT ON public.customer_order_notice_feed TO ccraices_app");
  await client.query("GRANT SELECT (recipient_id, notice_key), INSERT (recipient_id, notice_key) ON public.customer_order_notice_reads TO ccraices_app");
}

async function main() {
  config({ path: resolve(__dirname, "../../../.env"), quiet: true });
  const { PRISMA_DATABASE_URL, APP_MODE } = process.env;
  if (!PRISMA_DATABASE_URL) {
    throw new Error("Configura PRISMA_DATABASE_URL con pnpm dev:setup.");
  }

  const localUrl = new URL(PRISMA_DATABASE_URL);
  if (!["postgresql:", "postgres:"].includes(localUrl.protocol)
    || !["127.0.0.1", "localhost", "[::1]"].includes(localUrl.hostname)
    || localUrl.search || localUrl.hash || decodeURIComponent(localUrl.pathname) === `/${demoDatabase}`) {
    throw new Error("Usa la URL administrativa del PostgreSQL local y una base distinta de ccraices_demo.");
  }

  const action = process.argv[2];
  if (action === "demo" && APP_MODE !== undefined && APP_MODE !== "demo") {
    throw new Error("El comando demo está deshabilitado para el APP_MODE actual.");
  }

  const admin = new Client({ connectionString: localUrl.href, connectionTimeoutMillis: 3_000 });
  try {
    await admin.connect();

    if (action === "migrate") {
      deployMigrations(localUrl);
      await grantCatalogRead(admin);
      await grantOrderNotices(admin);
      return;
    }

    if (action !== "demo") {
      throw new Error("Selecciona migrate o demo.");
    }

    await admin.query("SELECT pg_advisory_lock(20261225, 2)");
    const { rowCount } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [demoDatabase]);
    if (rowCount === 0) {
      await admin.query("CREATE DATABASE ccraices_demo TEMPLATE template0");
    }
    await admin.query("REVOKE CONNECT ON DATABASE ccraices_demo FROM PUBLIC");
  } finally {
    await admin.end();
  }

  const demoUrl = new URL(`/${demoDatabase}`, localUrl);
  deployMigrations(demoUrl);

  const { createPrismaClient } = require("../dist/client.js");
  const { seedReference } = require("../seeds/reference.cjs");
  const { seedDemo } = require("../seeds/demo.cjs");
  const prisma = createPrismaClient(demoUrl.href);
  process.env.APP_MODE = "demo";
  try {
    await seedReference(prisma);
    await seedDemo(prisma);
    const demoAdmin = new Client({ connectionString: demoUrl.href, connectionTimeoutMillis: 3_000 });
    try {
      await demoAdmin.connect();
      await grantCatalogRead(demoAdmin);
      await grantOrderNotices(demoAdmin);
      await demoAdmin.query("GRANT SELECT, INSERT ON public.shipping_quotes TO ccraices_app");
      await demoAdmin.query("GRANT SELECT, INSERT ON public.orders, public.order_lines TO ccraices_app");
      await demoAdmin.query("GRANT SELECT, INSERT ON public.order_confirmations TO ccraices_app");
      await demoAdmin.query("GRANT SELECT, INSERT ON public.simulated_payments TO ccraices_app");
      await demoAdmin.query("GRANT SELECT, INSERT ON public.order_cancellations TO ccraices_app");
      await demoAdmin.query("GRANT SELECT (id, name, slug, is_published) ON public.stores TO ccraices_app");
      await demoAdmin.query("GRANT SELECT ON public.supplier_memberships TO ccraices_app");
      await demoAdmin.query("GRANT SELECT ON public.supplier_product_baseline TO ccraices_app");
      await demoAdmin.query("GRANT SELECT, INSERT, UPDATE (id, content, thumbnail), DELETE ON public.product_photos TO ccraices_app");
      await demoAdmin.query("GRANT SELECT, INSERT (store_id, name) ON public.product_categories TO ccraices_app");
      await demoAdmin.query("GRANT SELECT, INSERT (id, customer_id, store_id, product_id, kind, previous, proposal, updated_at) ON public.supplier_catalog_requests TO ccraices_app");
      await demoAdmin.query("GRANT UPDATE (previous, proposal, submitted_at, status, revision, updated_at) ON public.supplier_catalog_requests TO ccraices_app");
      await demoAdmin.query("GRANT UPDATE (accepted_at, revoked_at) ON public.supplier_memberships TO ccraices_app");
      await demoAdmin.query("GRANT SELECT ON public.supplier_applications TO ccraices_app");
      await demoAdmin.query("GRANT SELECT ON public.supplier_contract_versions TO ccraices_app");
      await demoAdmin.query("GRANT SELECT, INSERT ON public.supplier_contract_events TO ccraices_app");
      await demoAdmin.query("GRANT INSERT (customer_id, business_name, request_id, reason, dossier) ON public.supplier_applications TO ccraices_app");
      await demoAdmin.query(`GRANT SELECT, INSERT (application_id, kind, version, name, byte_size, content, uploaded_at)
        ON public.supplier_document_versions TO ccraices_app`);
      await demoAdmin.query("GRANT SELECT, INSERT, DELETE ON public.supplier_application_drafts TO ccraices_app");
      await demoAdmin.query("GRANT UPDATE (sections, revision, updated_at) ON public.supplier_application_drafts TO ccraices_app");
      await demoAdmin.query("GRANT SELECT, INSERT ON public.order_fulfillment_events TO ccraices_app");
      await demoAdmin.query("GRANT SELECT, INSERT ON public.order_shipment_records TO ccraices_app");
      await demoAdmin.query("GRANT SELECT, INSERT ON public.order_shipment_updates TO ccraices_app");
      await demoAdmin.query("GRANT SELECT, INSERT ON public.pqrs_cases TO ccraices_app");
      await demoAdmin.query("GRANT UPDATE (status, priority, revision, assignee_id) ON public.pqrs_cases TO ccraices_app");
      await demoAdmin.query("GRANT SELECT ON public.pqrs_staff TO ccraices_app");
      await demoAdmin.query("GRANT SELECT ON public.internal_staff_access TO ccraices_app");
      await demoAdmin.query("GRANT SELECT, INSERT, DELETE ON public.pqrs_staff_sessions TO ccraices_app");
      await demoAdmin.query("GRANT SELECT, INSERT ON public.pqrs_activities TO ccraices_app");
      await demoAdmin.query("GRANT SELECT, INSERT ON public.pqrs_return_progress TO ccraices_app");
      await demoAdmin.query("GRANT INSERT (recipient_id, source, case_id, kind) ON public.internal_case_notices TO ccraices_app");
      await demoAdmin.query("GRANT SELECT, INSERT ON public.pqrs_attachments TO ccraices_app");
      await demoAdmin.query("GRANT SELECT, INSERT ON public.pqrs_reopen_requests TO ccraices_app");
      await demoAdmin.query("GRANT UPDATE (decision, response, decision_activity_id) ON public.pqrs_reopen_requests TO ccraices_app");
      await demoAdmin.query("GRANT SELECT, INSERT ON public.customers TO ccraices_app");
      await demoAdmin.query("GRANT UPDATE (google_firebase_uid) ON public.customers TO ccraices_app");
      await demoAdmin.query("GRANT SELECT, INSERT, DELETE ON public.customer_sessions TO ccraices_app");
      await demoAdmin.query("GRANT SELECT, INSERT, UPDATE ON public.saved_customer_carts TO ccraices_app");
      await demoAdmin.query(`GRANT SELECT, INSERT, UPDATE (saved_at, is_default, department_code, municipality_code, address_line, address_details), DELETE
        ON public.saved_customer_addresses TO ccraices_app`);
      await demoAdmin.query("GRANT CONNECT ON DATABASE ccraices_demo TO ccraices_app");
      await provisionCatalogAdmin(demoAdmin, demoUrl);
    } finally {
      await demoAdmin.end();
    }
    console.log("Catálogos de referencia y catálogo demo cargados en ccraices_demo.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

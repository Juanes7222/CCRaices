import { createHash, randomBytes, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { InternalInbox } from "../packages/shared/internal-inbox";
import { samplePdf } from "./fixtures/private-files";
import { admin, api, openDemoDatabase, prepareReviewer, web } from "./fixtures/supplier-journey";

test.skip(process.env.CCRAICES_INTERNAL_INBOX_E2E !== "1", "Ejecuta pnpm test:internal-inbox con la base demo local.");

test("La central reúne expedientes originales y conserva sus accesos e historial", async ({ page, context, request }) => {
  test.setTimeout(90_000);
  const db = openDemoDatabase();
  const tag = "Central E2E " + randomBytes(5).toString("hex");
  const email = tag.replaceAll(" ", "-").toLowerCase() + "@example.test";
  const subject = tag + " Consulta PQRS";
  const activity = "Actuación original de la prueba de la central.";
  const catalogId = randomUUID();
  const appliedId = randomUUID();
  const draftId = randomUUID();
  const applicationId = randomUUID();
  let caseId: string | undefined;
  let staffId: string | undefined;
  let customerId: string | undefined;

  try {
    await prepareReviewer(db, context, email);
    const account = await db.customer.findUniqueOrThrow({ where: { email }, select: { id: true } });
    customerId = account.id;
    const store = await db.store.findUniqueOrThrow({ where: { slug: "ruben" }, select: { id: true } });
    const filedAt = new Date();
    await db.supplierApplication.create({ data: { id: applicationId, customerId, requestId: randomUUID(), businessName: tag + " Taller", reason: "Postulación ficticia" } });
    await db.supplierCatalogRequest.createMany({ data: ([
      { id: catalogId, status: "submitted", submittedAt: filedAt, proposal: { name: tag + " Producto" } },
      { id: appliedId, status: "applied", submittedAt: filedAt, publishedAt: filedAt, publishedBy: customerId, proposal: { name: tag + " Aplicada" } },
      { id: draftId, status: "draft", proposal: { name: tag + " Borrador privado" } },
    ] as const).map(data => ({ ...data, customerId: account.id, storeId: store.id, kind: "SOL-01", updatedAt: filedAt })) });

    const filed = await request.post(api + "/support/cases", { data: {
      requestKey: randomUUID(), kind: "petition", name: "Cliente ficticio", email, subject,
      description: "Solicitud ficticia para probar la bandeja unificada.", acceptedDemoConditions: true,
    } });
    await expect(filed).toBeOK();
    const { reference, privateCode } = await filed.json();
    const original = await db.pqrsCase.findUniqueOrThrow({ where: { number: BigInt(reference.slice(4)) }, select: { id: true } });
    caseId = original.id;
    const pdf = samplePdf();
    const unreadable = Buffer.from("Archivo ficticio sin firma de imagen.");
    const attachments = [{ name: "Evidencia de revisión.pdf", content: pdf }, { name: "archivo-daño.png", content: unreadable }];
    await db.pqrsAttachment.createMany({ data: attachments.map((file, position) => ({
      caseId: original.id, position, ...file, byteSize: file.content.length,
      digest: createHash("sha256").update(file.content).digest("hex"),
    })) });
    const staffToken = randomBytes(32).toString("hex");
    const staff = await db.pqrsStaff.create({ data: {
      email, name: "Atención de prueba", passwordHash: "Cuenta ficticia sin acceso por contraseña",
      sessions: { create: { tokenDigest: createHash("sha256").update(staffToken).digest("hex"), expiresAt: new Date(Date.now() + 60_000 * 10) } },
    }, select: { id: true } });
    staffId = staff.id;
    const staffHeaders = { authorization: "Bearer " + staffToken };
    const activityResponse = await request.post(api + "/support/inbox/" + caseId + "/activities", { headers: staffHeaders, data: {
      requestId: randomUUID(), revision: 0, status: "in_review", priority: "high", assigneeId: staff.id, note: activity,
    } });
    await expect(activityResponse).toBeOK();

    const internalToken = (await context.cookies(admin)).find(cookie => cookie.name === "raices_internal")!.value;
    const headers = { authorization: "Bearer " + internalToken };
    const inbox = async (filters: Record<string, string> = {}) => {
      const response = await request.get(api + "/internal/inbox", { headers, params: { q: tag, ...filters } });
      await expect(response).toBeOK();
      return await response.json() as InternalInbox;
    };
    expect((await request.get(api + "/internal/inbox")).status()).toBe(401);
    expect((await request.get(api + "/internal/inbox", { headers: staffHeaders })).status()).toBe(401);
    expect((await inbox()).entries.map(entry => entry.id).sort()).toEqual([applicationId, catalogId, appliedId].sort());

    await db.pqrsStaff.update({ where: { id: staff.id }, data: { internalCustomerId: account.id } });
    const combined = await inbox();
    expect(combined.entries.map(entry => entry.id).sort()).toEqual([applicationId, catalogId, appliedId, caseId].sort());
    expect(combined.entries[0]).toMatchObject({ id: caseId, reference, status: "in_review", priority: "high" });
    expect(JSON.stringify(combined)).not.toContain(privateCode);
    expect(JSON.stringify(combined)).not.toContain(activity);
    const [pqrs] = combined.entries;
    expect(pqrs.ticket).toMatch(/^TKT-\d+$/);
    expect((await inbox({ q: pqrs.ticket! })).entries.map(entry => entry.id)).toEqual([caseId]);
    expect((await inbox({ source: "catalog", status: "catalog:applied" })).entries.map(entry => entry.id)).toEqual([appliedId]);

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(admin + "/central?q=" + encodeURIComponent(tag));
    const queue = page.getByRole("region", { name: "Bandeja unificada" });
    await expect(page.getByRole("heading", { name: "Central de solicitudes" })).toBeVisible();
    await expect(queue.getByRole("link", { name: new RegExp(subject) })).toContainText(reference);
    await expect(queue.locator(`a[href="/central/application/${applicationId}"]`)).toBeVisible();
    await expect(queue.getByRole("link", { name: /Producto/ })).toHaveAttribute("href", "/central/catalog/" + catalogId);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);

    const source = page.getByRole("combobox", { name: "Origen", exact: true });
    const status = page.getByRole("combobox", { name: "Estado", exact: true });
    const tracking = page.getByRole("group", { name: "Seguimiento" });
    await status.selectOption("catalog:applied");
    await expect(source).toHaveValue("catalog");
    await tracking.getByRole("button", { name: "Escalados" }).click();
    await expect(tracking.getByRole("button", { name: "Escalados" })).toHaveAttribute("aria-pressed", "true");
    await expect(queue.getByText("No hay expedientes para esta búsqueda.")).toBeVisible();
    await expect(page.getByRole("searchbox")).toHaveValue(tag);
    await expect(status).toHaveValue("catalog:applied");
    await tracking.getByRole("button", { name: "Todos" }).click();
    await expect(queue.getByRole("listitem")).toHaveCount(1);
    await expect(queue.locator(`a[href="/central/catalog/${appliedId}"]`)).toBeVisible();
    await page.setViewportSize({ width: 768, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(768);
    await page.setViewportSize({ width: 375, height: 812 });
    await source.selectOption("pqrs");
    await expect(status).toHaveValue("");
    await expect(status.locator('option[value="catalog:applied"]')).toHaveCount(0);
    await page.getByRole("button", { name: "Filtrar", exact: true }).click();
    await expect(queue.getByRole("list").getByRole("listitem")).toHaveCount(1);
    const detail = queue.getByRole("link", { name: new RegExp(subject) });
    await expect(detail).toHaveAttribute("href", "/central/pqrs/" + caseId);
    await context.addCookies([{ name: "raices_pqrs_session", value: staffToken, domain: "127.0.0.1", path: "/gestion.html", httpOnly: true }]);
    await detail.click();
    await expect(page).toHaveURL(admin + "/central/pqrs/" + caseId);
    await page.getByRole("link", { name: "Abrir central de PQRS" }).click();
    await expect(page.getByRole("heading", { name: "Historial de actuaciones" })).toBeVisible();
    await expect(page.getByText(activity, { exact: false })).toBeVisible();
    const attachmentLinks = page.getByRole("region", { name: "Adjuntos" });
    const caseUrl = page.url();
    const tabs = context.pages().length;
    await attachmentLinks.getByRole("button", { name: "Evidencia de revisión.pdf" }).click();
    const pdfDialog = page.getByRole("dialog", { name: "Evidencia de revisión.pdf" });
    await expect(pdfDialog).toBeVisible();
    await expect(page).toHaveURL(caseUrl);
    expect(context.pages()).toHaveLength(tabs);
    const previewUrl = web + await pdfDialog.locator("iframe").getAttribute("src");
    const preview = await context.request.get(previewUrl);
    await expect(preview).toBeOK();
    expect(preview.headers()).toMatchObject({
      "content-type": "application/pdf",
      "content-disposition": "inline; filename*=UTF-8''Evidencia%20de%20revisi%C3%B3n.pdf",
      "cache-control": "private, no-store",
      "x-frame-options": "SAMEORIGIN",
    });
    expect(preview.headers()["content-security-policy"]).toContain("frame-ancestors 'self'");
    expect(await preview.body()).toEqual(pdf);
    expect((await request.get(previewUrl)).status()).toBe(401);
    await pdfDialog.getByRole("button", { name: "Cerrar vista previa" }).click();
    await expect(pdfDialog).toBeHidden();
    await attachmentLinks.getByRole("button", { name: "archivo-daño.png" }).click();
    const invalidDialog = page.getByRole("dialog", { name: "archivo-daño.png" });
    const invalid = await invalidDialog.locator("iframe").getAttribute("src");
    expect((await context.request.get(web + invalid)).status()).toBe(415);
    await invalidDialog.getByRole("button", { name: "Cerrar vista previa" }).click();

    await db.supplierCatalogRequest.createMany({ data: Array.from({ length: 23 }, (_, index) => ({
      id: randomUUID(), customerId: account.id, storeId: store.id, kind: "SOL-01", status: "submitted",
      submittedAt: filedAt, proposal: { name: tag + " Producto " + index }, updatedAt: filedAt,
    })) });
    const first = await inbox();
    const second = await inbox({ page: "2" });
    expect(first.hasMore).toBe(true);
    expect(second.hasMore).toBe(false);
    expect(first.entries).toHaveLength(25);
    expect(second.entries).toHaveLength(2);
    expect(new Set([...first.entries, ...second.entries].map(entry => entry.id)).size).toBe(27);

    await db.pqrsStaff.update({ where: { id: staff.id }, data: { active: false } });
    expect([401, 404]).toContain((await context.request.get(previewUrl)).status());
    expect((await inbox({ source: "pqrs" })).entries).toEqual([]);
    expect((await inbox()).canReadPqrs).toBe(false);
    expect(await db.pqrsCase.count({ where: { subject } })).toBe(1);
    expect(await db.pqrsActivity.count({ where: { caseId } })).toBe(1);
  } finally {
    try {
      await db.$transaction(async tx => {
        if (caseId) {
          await tx.pqrsAttachment.deleteMany({ where: { caseId } });
          await tx.pqrsActivity.deleteMany({ where: { caseId } });
          await tx.pqrsCase.deleteMany({ where: { id: caseId } });
        }
        if (staffId) await tx.pqrsStaff.deleteMany({ where: { id: staffId } });
        if (customerId) {
          await tx.supplierCatalogRequest.deleteMany({ where: { customerId } });
          await tx.supplierApplication.deleteMany({ where: { id: applicationId, customerId } });
          await tx.catalogCreator.deleteMany({ where: { customerId } });
          await tx.customer.deleteMany({ where: { id: customerId } });
        }
      });
    } finally {
      await db.$disconnect();
    }
  }
});

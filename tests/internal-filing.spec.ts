import { createHash, randomBytes, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { InternalCaseDetail, InternalRequestOptions } from "../packages/shared/internal-inbox";
import { samplePdf } from "./fixtures/private-files";
import { admin, api, openDemoDatabase } from "./fixtures/supplier-journey";

test.skip(process.env.CCRAICES_INTERNAL_FILING_E2E !== "1", "Ejecuta pnpm test:internal-filing con la base demo local.");

test("Radica trámites del Anexo C con evidencia privada e historial", async ({ context, page, request }) => {
  test.setTimeout(90_000);
  const db = openDemoDatabase();
  const tag = "Radicación " + randomBytes(5).toString("hex");
  const email = tag.toLowerCase().replace("radicación ", "filing-") + "@example.test";
  const token = randomBytes(32).toString("hex");
  const headers = { authorization: "Bearer " + token };
  const permissions = ["requests.read", "requests.create", "requests.attach", "requests.escalate"];
  const fields = { requestKey: randomUUID(), typeCode: "SOL-09", subject: tag, requester: "Solicitante de prueba",
    description: "La persona solicita la revisión de un trámite interno." };
  const pdf = samplePdf();
  const fileName = "Soporte de radicación.pdf";
  let actorId: string | undefined;
  try {
    const actor = await db.customer.create({ data: {
      name: "Operador " + tag, email, googleFirebaseUid: email, internalStaff: { create: { role: "employee", permissions } },
      sessions: { create: { audience: "internal", expiresAt: new Date(Date.now() + 900_000),
        tokenDigest: createHash("sha256").update(token).digest("hex") } },
    } });
    actorId = actor.id;
    await context.addCookies([{ name: "raices_internal", value: token, url: admin, httpOnly: true }]);
    const catalog = await request.get(api + "/internal/requests/types", { headers });
    await expect(catalog).toBeOK();
    const { types } = await catalog.json() as InternalRequestOptions;
    expect(types.map(item => item.code)).toEqual(Array.from({ length: 25 }, (_, index) => `SOL-${String(index + 1).padStart(2, "0")}`));
    expect(types.find(item => item.code === "SOL-09")).toMatchObject({
      name: "Cambio de cuenta bancaria", category: { code: "ECO", name: "Económicas", requiresAdminApproval: true },
    });
    expect(types.at(-1)).toMatchObject({ name: "Otras solicitudes", category: { code: "OTR", requiresAdminApproval: false } });

    await page.goto(admin + "/central");
    await page.getByRole("link", { name: "Radicar solicitud interna" }).click();
    await page.getByLabel("Tipo de solicitud").selectOption(fields.typeCode);
    await page.getByLabel("Solicitante").fill(fields.requester);
    await page.getByLabel("Asunto").fill(fields.subject);
    await page.getByLabel("Descripción").fill(fields.description);
    await page.getByLabel("Evidencias").setInputFiles({ name: fileName, mimeType: "application/pdf", buffer: pdf });
    await page.getByRole("button", { name: "Revisar solicitud" }).click();
    await expect(page.getByText("Este trámite requiere autorización administrativa antes de su ejecución.")).toBeVisible();
    expect(await db.internalRequest.count({ where: { filerId: actor.id } })).toBe(0);
    await page.getByRole("button", { name: "Radicar solicitud", exact: true }).click();
    await expect(page).toHaveURL(/\/central\/internal\/[\da-f-]+$/);
    const caseId = page.url().split("/").at(-1)!;
    await expect(page.getByRole("heading", { name: tag })).toBeVisible();
    const history = page.getByRole("region", { name: "Historial de actuaciones" });
    await expect(history).toContainText(/RAD-INT-\d+ · TKT-INT-\d+/);
    await expect(history).toContainText(actor.name);
    await expect(history).toContainText(fileName);

    const casePath = api + "/internal/cases/internal/" + caseId;
    const detail = await request.get(casePath, { headers });
    await expect(detail).toBeOK();
    const { filing } = await detail.json() as InternalCaseDetail;
    const evidence = filing!.evidence[0];
    expect(filing).toMatchObject({ requester: fields.requester, filer: actor.name, evidence: [{ name: fileName }] });
    const evidencePath = `/evidencias/${caseId}/${evidence.id}?vista=previa`;
    expect((await request.get(admin + evidencePath)).status()).toBe(401);
    const preview = await context.request.get(admin + evidencePath);
    await expect(preview).toBeOK();
    expect(preview.headers()["content-type"]).toBe("application/pdf");
    expect(await preview.body()).toEqual(pdf);
    const evidenceApi = api + `/internal/requests/${caseId}/evidence/${evidence.id}`;
    expect((await request.get(evidenceApi.replace(caseId, randomUUID()), { headers })).status()).toBe(404);
    const payload = { ...fields, evidenceNames: "[]" };
    const first = await request.post(api + "/internal/requests", { headers, multipart: payload });
    await expect(first).toBeOK();
    const duplicate = await request.post(api + "/internal/requests", { headers, multipart: payload });
    expect(await duplicate.json()).toEqual(await first.json());
    expect((await request.post(api + "/internal/requests", { headers, multipart: { ...payload, subject: tag + " distinto" } })).status()).toBe(409);

    const escalation = page.getByRole("form", { name: "Gestionar escalamiento" });
    await escalation.getByLabel("Escalamiento").selectOption("yes");
    await escalation.getByLabel("Motivo").fill("Requiere seguimiento interno.");
    await escalation.getByRole("button", { name: "Guardar" }).click();
    await expect(history).toContainText("Requiere seguimiento interno.");
    await expect(history).toContainText("Radicación interna");
    await page.goto(admin + "/central?origen=internal&q=" + encodeURIComponent(tag));
    await expect(page.getByRole("listitem").filter({ hasText: tag })).toHaveCount(2);

    await db.internalStaffAccess.update({ where: { customerId: actor.id }, data: { permissions: ["requests.read", "requests.create"] } });
    expect((await request.post(api + "/internal/requests", { headers, multipart: {
      ...fields, requestKey: randomUUID(), evidenceNames: JSON.stringify([fileName]),
      evidence: { name: fileName, mimeType: "application/pdf", buffer: pdf },
    } })).status()).toBe(403);
    await db.internalStaffAccess.update({ where: { customerId: actor.id }, data: { permissions: [] } });
    expect((await request.get(casePath, { headers })).status()).toBe(403);
    expect((await request.get(evidenceApi, { headers })).status()).toBe(403);
    expect((await context.request.get(admin + evidencePath)).status()).toBe(404);
    expect((await request.post(api + "/internal/requests", { headers, multipart: payload })).status()).toBe(403);
  } finally {
    try {
      if (actorId) {
        const cases = await db.internalRequest.findMany({ where: { filerId: actorId }, select: { id: true } });
        const ids = cases.map(({ id }) => id);
        await db.internalCaseEvent.deleteMany({ where: { source: "internal", caseId: { in: ids } } });
        await db.internalCaseManagement.deleteMany({ where: { source: "internal", caseId: { in: ids } } });
        await db.internalRequestEvidence.deleteMany({ where: { requestId: { in: ids } } });
        await db.internalRequest.deleteMany({ where: { filerId: actorId } });
        await db.internalStaffAccess.delete({ where: { customerId: actorId } });
        await db.customer.delete({ where: { id: actorId } });
      }
    } finally {
      await db.$disconnect();
    }
  }
});

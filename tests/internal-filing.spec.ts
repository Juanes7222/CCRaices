import { createHash, randomBytes, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { InternalCaseDetail, InternalRequestOptions } from "../packages/shared/internal-inbox";
import { samplePdf } from "./fixtures/private-files";
import { admin, api, openDemoDatabase } from "./fixtures/supplier-journey";

test.skip(process.env.CCRAICES_INTERNAL_FILING_E2E !== "1", "Ejecuta pnpm test:internal-filing con la base demo local.");

test("Radica y autoriza trámites del Anexo C con evidencia privada e historial", async ({ context, page, request }) => {
  test.setTimeout(90_000);
  const db = openDemoDatabase();
  const tag = "Radicación " + randomBytes(5).toString("hex");
  const email = tag.toLowerCase().replace("radicación ", "filing-") + "@example.test";
  const token = randomBytes(32).toString("hex");
  const headers = { authorization: "Bearer " + token };
  const permissions = ["requests.read", "requests.create", "requests.attach", "requests.escalate", "requests.authorize"];
  const fields = { requestKey: randomUUID(), typeCode: "SOL-09", subject: tag, requester: "Solicitante de prueba",
    description: "La persona solicita la revisión de un trámite interno." };
  const pdf = samplePdf();
  const fileName = "Soporte de radicación.pdf";
  let actorId: string | undefined;
  const reviewers: string[] = [];

  async function reviewer(role: "a1" | "a2") {
    const session = randomBytes(32).toString("hex");
    const reviewerEmail = role + "-" + email;
    const account = await db.customer.create({ data: {
      name: role.toUpperCase() + " " + tag, email: reviewerEmail, googleFirebaseUid: reviewerEmail,
      internalStaff: { create: { role } },
      sessions: { create: { audience: "internal", expiresAt: new Date(Date.now() + 900_000),
        tokenDigest: createHash("sha256").update(session).digest("hex") } },
    } });
    reviewers.push(account.id);
    return { ...account, session, headers: { authorization: "Bearer " + session } };
  }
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
    const { filing, entry, actions } = await detail.json() as InternalCaseDetail;
    expect(entry.status).toBe("pending_authorization");
    expect(actions).not.toContain("authorize");
    await expect(page.getByRole("form", { name: "Autorización administrativa" })).toHaveCount(0);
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

    await page.getByRole("button", { name: "Gestionar escalamiento" }).click();
    const escalation = page.getByRole("form", { name: "Gestionar escalamiento" });
    await escalation.getByLabel("Escalamiento").selectOption("yes");
    await escalation.getByLabel("Motivo").fill("Requiere seguimiento interno.");
    await escalation.getByRole("button", { name: "Guardar" }).click();
    await expect(history).toContainText("Requiere seguimiento interno.");
    await expect(history).toContainText("Radicación interna");
    const approve = { action: "authorize", outcome: "approved", reason: "La evidencia respalda la solicitud.", revision: 1, pqrsRevision: null };
    expect((await request.post(casePath, { headers, data: approve })).status()).toBe(403);
    await page.goto(admin + "/central?origen=internal&q=" + encodeURIComponent(tag));
    await expect(page.getByRole("listitem").filter({ hasText: tag })).toHaveCount(2);

    const a1 = await reviewer("a1");
    const a2 = await reviewer("a2");
    await context.addCookies([{ name: "raices_internal", value: a1.session, url: admin, httpOnly: true }]);
    await page.goto(admin + "/central/internal/" + caseId);
    const authorization = page.getByRole("form", { name: "Autorización administrativa" });
    await authorization.getByLabel("Decisión").selectOption("approved");
    await authorization.getByLabel("Motivo").fill(approve.reason);
    await authorization.getByRole("button", { name: "Guardar" }).click();
    await expect(history).toContainText(approve.reason);
    await expect(history).toContainText(a1.name + " (A1)");
    await expect(page.getByText("Ejecución del trámite pendiente.")).toBeVisible();
    await expect(authorization).toHaveCount(0);

    const secondId = (await first.json()).id as string;
    const secondPath = api + "/internal/cases/internal/" + secondId;
    const reject = { ...approve, revision: 0, outcome: "rejected", reason: "Falta el soporte requerido." };
    expect((await request.post(secondPath, { headers: a2.headers, data: { ...reject, reason: "   " } })).status()).toBe(400);
    const outcomes = await Promise.all([
      request.post(secondPath, { headers: a2.headers, data: reject }),
      request.post(secondPath, { headers: a2.headers, data: reject }),
    ]);
    expect(outcomes.map(result => result.status()).sort()).toEqual([200, 409]);
    expect((await (await request.get(secondPath, { headers: a2.headers })).json()) as InternalCaseDetail).toMatchObject({
      entry: { status: "rejected" },
      events: [{ action: "authorize", next: "rejected", actor: a2.name, actorRole: "a2", reason: reject.reason }],
    });
    expect((await request.post(casePath, { headers: a2.headers, data: { ...approve, outcome: "rejected" } })).status()).toBe(409);

    const regular = await request.post(api + "/internal/requests", { headers, multipart: {
      ...payload, typeCode: "SOL-25", requestKey: randomUUID(),
    } });
    await expect(regular).toBeOK();
    const regularPath = api + "/internal/cases/internal/" + (await regular.json()).id;
    expect((await request.post(regularPath, { headers: a1.headers, data: { ...approve, revision: 0 } })).status()).toBe(409);
    await page.goto(admin + "/central?origen=internal&estado=internal%3Aapproved&q=" + encodeURIComponent(tag));
    await expect(page.getByRole("listitem").filter({ hasText: tag })).toHaveCount(1);
    await context.addCookies([{ name: "raices_internal", value: token, url: admin, httpOnly: true }]);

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
        await db.internalRequestDecision.deleteMany({ where: { requestId: { in: ids } } });
        await db.internalCaseEvent.deleteMany({ where: { source: "internal", caseId: { in: ids } } });
        await db.internalCaseManagement.deleteMany({ where: { source: "internal", caseId: { in: ids } } });
        await db.internalRequestEvidence.deleteMany({ where: { requestId: { in: ids } } });
        await db.internalRequest.deleteMany({ where: { filerId: actorId } });
        await db.internalStaffAccess.delete({ where: { customerId: actorId } });
        await db.customer.delete({ where: { id: actorId } });
      }
      await db.internalStaffAccess.deleteMany({ where: { customerId: { in: reviewers } } });
      await db.customer.deleteMany({ where: { id: { in: reviewers } } });
    } finally {
      await db.$disconnect();
    }
  }
});

test("Programa, registra y verifica la ejecución con permisos y evidencias por actuación", async ({ context, page, request }) => {
  test.setTimeout(90_000);
  const db = openDemoDatabase();
  const key = randomBytes(5).toString("hex");
  const caseId = randomUUID();
  const subject = "Seguimiento SOL " + key;
  const token = randomBytes(32).toString("hex");
  const headers = { authorization: "Bearer " + token };
  const actorIds: string[] = [];
  const caseUrl = api + "/internal/cases/internal/" + caseId;
  const actionUrl = api + "/internal/requests/" + caseId + "/work";
  const pdf = samplePdf();
  const date = new Date(Date.now() + 2 * 24 * 60 * 60_000).toISOString().slice(0, 16);
  const alternative = new Date(Date.now() + 3 * 24 * 60 * 60_000).toISOString().slice(0, 16);
  const send = (action: string, revision: number, extra: Record<string, string> = {}) =>
    request.post(actionUrl, { headers, multipart: {
      action, revision: String(revision), reason: "Seguimiento del trámite de prueba.", ...extra,
    } });

  try {
    const email = "ejecucion-" + key + "@example.test";
    const actor = await db.customer.create({ data: {
      name: "Operador " + key, email, googleFirebaseUid: email,
      internalStaff: { create: { role: "employee", permissions: ["requests.read", "requests.schedule", "requests.attach"] } },
      sessions: { create: { audience: "internal", expiresAt: new Date(Date.now() + 900_000),
        tokenDigest: createHash("sha256").update(token).digest("hex") } },
    } });
    actorIds.push(actor.id);
    const a1 = await db.customer.create({ data: { name: "Administrador de prueba", email: "autoriza-" + email,
      googleFirebaseUid: "autoriza-" + email, internalStaff: { create: { role: "a1" } } } });
    actorIds.push(a1.id);
    await db.internalRequest.create({ data: {
      id: caseId, requestKey: randomUUID(), requestDigest: "1".repeat(64), typeCode: "SOL-23",
      subject, description: "Solicitud de soporte ficticia para probar el seguimiento.", requester: "Solicitante de prueba",
      filerId: actor.id, filerName: actor.name,
      decision: { create: { actorId: a1.id, actorRole: "a1", actorName: a1.name, outcome: "approved", reason: "Trabajo autorizado." } },
    } });
    const grant = (...permissions: string[]) => db.internalStaffAccess.update({
      where: { customerId: actor.id }, data: { permissions: ["requests.read", ...permissions] },
    });
    await context.addCookies([{ name: "raices_internal", value: token, url: admin, httpOnly: true }]);
    await page.goto(admin + "/central/internal/" + caseId);
    const schedule = page.getByRole("form", { name: "Programar ejecución" });
    await expect(schedule).toBeVisible();
    expect((await send("execute", 0)).status()).toBe(403);
    expect((await send("schedule", 0, { scheduledAt: "2000-01-01T10:00:00-05:00" })).status()).toBe(400);

    await schedule.getByLabel("Fecha y hora programadas").fill(date);
    await schedule.getByLabel("Motivo").fill("Se acordó la fecha del trabajo.");
    await schedule.getByLabel("Evidencias").setInputFiles({ name: "Plan de trabajo.pdf", mimeType: "application/pdf", buffer: pdf });
    await schedule.getByRole("button", { name: "Guardar" }).click();
    const history = page.getByRole("region", { name: "Historial de actuaciones" });
    await expect(history).toContainText("Se acordó la fecha del trabajo.");
    await expect(history).toContainText("Plan de trabajo.pdf");
    await expect(page.getByRole("form", { name: "Registrar ejecución" })).toHaveCount(0);

    const reschedule = page.getByRole("form", { name: "Reprogramar ejecución" });
    await reschedule.getByLabel("Fecha y hora programadas").fill(alternative);
    await reschedule.getByLabel("Motivo").fill("Se ajustó la fecha con el solicitante.");
    await reschedule.getByRole("button", { name: "Guardar" }).click();
    await expect(history).toContainText("Reprogramación");

    await grant("requests.execute");
    expect((await send("schedule", 2, { scheduledAt: date + ":00-05:00" })).status()).toBe(403);
    expect((await send("execute", 1)).status()).toBe(409);
    const executionPayload = {
      action: "execute", revision: "2", reason: "Se corrigió el problema reportado.",
      evidenceNames: JSON.stringify(["Resultado.pdf"]),
      evidence: { name: "resultado.pdf", mimeType: "application/pdf", buffer: pdf },
    };
    expect((await request.post(actionUrl, { headers, multipart: executionPayload })).status()).toBe(403);
    await grant("requests.execute", "requests.attach");
    await page.reload();
    const execute = page.getByRole("form", { name: "Registrar ejecución" });
    await execute.getByLabel("Motivo").fill(executionPayload.reason);
    await execute.getByLabel("Evidencias").setInputFiles({
      name: "Resultado.pdf", mimeType: "application/pdf", buffer: pdf,
    });
    await execute.getByRole("button", { name: "Guardar" }).click();
    await expect(history).toContainText("Resultado.pdf");
    // Simulate a clock adjustment between revisions on this disposable case.
    await db.internalRequestWorkEvent.updateMany({
      where: { requestId: caseId, revision: 3 }, data: { createdAt: new Date(Date.now() - 60_000) },
    });
    expect((await send("verify", 3)).status()).toBe(403);
    expect((await send("execute", 3)).status()).toBe(409);

    await grant("requests.verify", "requests.attach");
    await page.reload();
    const verify = page.getByRole("form", { name: "Verificar ejecución" });
    await verify.getByLabel("Motivo").fill("Se comprobó la corrección con el solicitante.");
    await verify.getByLabel("Evidencias").setInputFiles({ name: "Verificación.pdf", mimeType: "application/pdf", buffer: pdf });
    await verify.getByRole("button", { name: "Guardar" }).click();
    await expect(history).toContainText("Se comprobó la corrección con el solicitante.");
    await expect(history.getByRole("heading", { level: 3 })).toHaveText([
      "Verificación", "Ejecución", "Reprogramación", "Programación", "Autorización administrativa", "Radicación interna",
    ]);
    await expect(verify).toHaveCount(0);
    const detail = await request.get(caseUrl, { headers });
    await expect(detail).toBeOK();
    const body: InternalCaseDetail = await detail.json();
    expect(body).toMatchObject({ entry: { status: "verified" }, revision: 4, filing: { evidence: [] }, actions: [] });
    expect(body.events.map(event => event.action)).toEqual(["verify", "execute", "schedule", "schedule", "authorize"]);
    expect(body.events[0]).toMatchObject({ actor: actor.name, actorRole: "employee", previous: "executed",
      evidence: [{ name: "Verificación.pdf" }] });
    expect(body.events[2]).toMatchObject({ previous: "scheduled", scheduledAt: new Date(alternative + ":00-05:00").toISOString() });
    expect(body.events[3]).toMatchObject({ previous: "approved", scheduledAt: new Date(date + ":00-05:00").toISOString() });
    await history.getByRole("button", { name: /Verificación\.pdf/ }).click();
    const modal = page.getByRole("dialog", { name: "Verificación.pdf" });
    const previewUrl = await modal.locator("iframe").getAttribute("src");
    const preview = await context.request.get(admin + previewUrl);
    await expect(preview).toBeOK();
    expect(await preview.body()).toEqual(pdf);
    await modal.getByRole("button", { name: "Cerrar vista previa" }).click();
    await page.goto(admin + "/central?origen=internal&estado=internal%3Averified&q=" + encodeURIComponent(subject));
    await expect(page.getByRole("link", { name: new RegExp(subject) })).toBeVisible();
    await grant();
    expect((await send("verify", 4)).status()).toBe(403);
    await db.internalStaffAccess.update({ where: { customerId: actor.id }, data: { active: false } });
    expect((await context.request.get(admin + previewUrl)).status()).toBe(404);
  } finally {
    try {
      await db.internalRequestEvidence.deleteMany({ where: { requestId: caseId } });
      await db.internalRequestWorkEvent.deleteMany({ where: { requestId: caseId } });
      await db.internalCaseManagement.deleteMany({ where: { source: "internal", caseId } });
      await db.internalRequestDecision.deleteMany({ where: { requestId: caseId } });
      await db.internalRequest.deleteMany({ where: { id: caseId } });
      await db.internalStaffAccess.deleteMany({ where: { customerId: { in: actorIds } } });
      await db.customer.deleteMany({ where: { id: { in: actorIds } } });
    } finally {
      await db.$disconnect();
    }
  }
});

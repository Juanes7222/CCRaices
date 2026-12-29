import { createHash, randomBytes, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { InboxSource, InternalCaseDetail, InternalInbox } from "../packages/shared/internal-inbox";
import type { InternalNotifications } from "../packages/shared/internal-notifications";
import { admin, api, openDemoDatabase, prepareReviewer } from "./fixtures/supplier-journey";

test.skip(process.env.CCRAICES_INTERNAL_CASES_E2E !== "1", "Ejecuta pnpm test:internal-cases con la base demo local.");

test("La central gestiona expedientes y notifica al responsable con los permisos vigentes", async ({ page, context, request, browser }) => {
  test.setTimeout(90_000);
  const db = openDemoDatabase();
  const key = randomBytes(5).toString("hex");
  const tag = "Seguimiento " + key;
  const adminEmail = `gestion-${key}@example.test`;
  const employeeEmail = `atencion-${key}@example.test`;
  const employeeName = "Empleado " + tag;
  const identifiers = { application: randomUUID(), catalog: randomUUID(), pqrs: "" };
  const draftId = randomUUID();
  const accounts: string[] = [];
  const staffIds: string[] = [];
  const notificationsPath = api + "/internal/notifications";
  const auth = (token: string) => ({ authorization: "Bearer " + token });
  const path = (source: InboxSource) => api + "/internal/cases/" + source + "/" + identifiers[source];
  const permissions = ["applications.read", "catalog.read", "catalog.deadline", "pqrs.read"];
  const read = async (source: InboxSource, token: string): Promise<InternalCaseDetail> => {
    const response = await request.get(path(source), { headers: auth(token) });
    await expect(response).toBeOK();
    return response.json();
  };
  const change = (source: InboxSource, token: string, current: InternalCaseDetail, fields: object) =>
    request.post(path(source), { headers: auth(token), data: {
      revision: current.revision, pqrsRevision: current.pqrsRevision, ...fields,
    } });
  const filtered = async (alert: string, token: string) => {
    const response = await request.get(api + "/internal/inbox", { headers: auth(token), params: { alert, q: tag } });
    await expect(response).toBeOK();
    return (await response.json() as InternalInbox).entries;
  };
  const notifications = async (token: string) => {
    const response = await request.get(notificationsPath, { headers: auth(token) });
    await expect(response).toBeOK();
    return (await response.json() as InternalNotifications).entries;
  };
  const markRead = (id: string, token: string) =>
    request.post(`${notificationsPath}/${encodeURIComponent(id)}/read`, { headers: auth(token) });

  try {
    await prepareReviewer(db, context, adminEmail);
    const reviewer = await db.customer.findUniqueOrThrow({ where: { email: adminEmail }, select: { id: true, name: true } });
    accounts.push(reviewer.id);
    await db.internalStaffAccess.create({ data: { customerId: reviewer.id, role: "a1" } });
    const a1 = (await context.cookies(admin)).find(cookie => cookie.name === "raices_internal")!.value;
    const employeeToken = randomBytes(32).toString("hex");
    const employee = await db.customer.create({ data: {
      name: employeeName, email: employeeEmail, googleFirebaseUid: employeeEmail,
      internalStaff: { create: { role: "employee", permissions } },
      sessions: { create: { audience: "internal", expiresAt: new Date(Date.now() + 600_000),
        tokenDigest: createHash("sha256").update(employeeToken).digest("hex") } },
    }, select: { id: true } });
    accounts.push(employee.id);
    for (const [customer, email, name] of [[reviewer.id, adminEmail, "Supervisor de atención"], [employee.id, employeeEmail, employeeName]]) {
      const staff = await db.pqrsStaff.create({ data: {
        name, email, internalCustomerId: customer, passwordHash: "Cuenta ficticia sin acceso por contraseña",
      }, select: { id: true } });
      staffIds.push(staff.id);
    }
    const store = await db.store.findUniqueOrThrow({ where: { slug: "ruben" }, select: { id: true } });
    await db.supplierApplication.create({ data: {
      id: identifiers.application, customerId: employee.id, businessName: tag + " Taller", requestId: randomUUID(), reason: "Postulación de prueba",
    } });
    await db.supplierCatalogRequest.create({ data: {
      id: identifiers.catalog, customerId: employee.id, storeId: store.id, kind: "SOL-01", status: "submitted",
      submittedAt: new Date(), proposal: { name: tag + " Producto" },
    } });
    await db.supplierCatalogRequest.create({ data: {
      id: draftId, customerId: employee.id, storeId: store.id, kind: "SOL-01", proposal: { name: tag + " Borrador" },
    } });
    const draft = api + "/internal/cases/catalog/" + draftId;
    expect((await request.get(draft, { headers: auth(a1) })).status()).toBe(404);
    expect((await request.post(draft, { headers: auth(a1), data: {
      action: "escalate", revision: 0, pqrsRevision: null, escalated: true, reason: "Intento de escalar un borrador.",
    } })).status()).toBe(404);
    const filed = await request.post(api + "/support/cases", { data: {
      requestKey: randomUUID(), kind: "petition", name: "Cliente de prueba", email: employeeEmail, subject: tag + " PQRS",
      description: "Expediente para verificar la asignación desde la central.", acceptedDemoConditions: true,
    } });
    await expect(filed).toBeOK();
    const { reference } = await filed.json();
    identifiers.pqrs = (await db.pqrsCase.findUniqueOrThrow({ where: { number: BigInt(reference.slice(4)) }, select: { id: true } })).id;

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(admin + "/central?q=" + encodeURIComponent(tag));
    await page.getByRole("link", { name: "Gestionar expediente " + identifiers.application }).click();
    await expect(page.getByRole("heading", { name: tag + " Taller" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
    const tracking = page.getByRole("region", { name: "Seguimiento" });
    await page.evaluate(() => {
      let value = "";
      Object.defineProperty(navigator, "clipboard", { value: {
        writeText: async (text: string) => { value = text; },
        readText: async () => value,
      } });
    });
    await page.getByRole("button", { name: "Copiar referencia" }).click();
    await expect(page.getByText("Copiada", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(identifiers.application);
    const assignButton = tracking.getByRole("button", { name: "Asignar responsable" });
    await expect(tracking.getByRole("form")).toHaveCount(0);
    await assignButton.press("Enter");
    const assignment = page.getByRole("form", { name: "Asignar responsable" });
    await assignment.getByLabel("Motivo").press("Escape");
    await expect(assignButton).toBeFocused();
    await expect(assignButton).toHaveAttribute("aria-expanded", "false");
    await assignButton.click();
    await assignment.getByLabel("Responsable").selectOption(employee.id);
    await assignment.getByLabel("Motivo").fill("El empleado verificará la postulación.");
    await assignment.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByText("El empleado verificará la postulación.")).toBeVisible();
    const assigned = await read("application", a1);
    expect(assigned.entry).toMatchObject({ status: "pending", responsible: employeeName });
    expect(assigned.events[0]).toMatchObject({ action: "assign", previous: null, next: { id: employee.id, name: employeeName }, actor: reviewer.name });
    expect((await change("application", employeeToken, assigned, { action: "assign", responsibleId: null, reason: "Retiro sin permiso." })).status()).toBe(403);

    await expect(assignButton).toHaveAttribute("aria-expanded", "false");
    await expect(assignButton).toContainText(employeeName);
    await tracking.getByRole("button", { name: "Gestionar escalamiento" }).click();
    const escalation = page.getByRole("form", { name: "Gestionar escalamiento" });
    await escalation.getByLabel("Escalamiento").selectOption("yes");
    await escalation.getByLabel("Motivo").fill("La postulación requiere apoyo.");
    await escalation.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByText("La postulación requiere apoyo.")).toBeVisible();
    expect((await filtered("escalated", a1)).map(entry => entry.id)).toEqual([identifiers.application]);
    expect((await change("application", a1, assigned, { action: "assign", responsibleId: null, reason: "Pantalla desactualizada." })).status()).toBe(409);
    const appNotices = await notifications(employeeToken);
    expect(appNotices.map(notice => notice.kind).sort()).toEqual(["assigned", "escalated"]);
    expect(appNotices.every(notice => notice.caseId === identifiers.application && notice.readAt === null)).toBe(true);
    expect(await notifications(a1)).toEqual([]);
    expect((await request.get(notificationsPath)).status()).toBe(401);
    expect((await markRead(appNotices[0].id, a1)).status()).toBe(404);

    const employeeContext = await browser.newContext({ viewport: { width: 375, height: 812 } });
    try {
      await employeeContext.addCookies([{ name: "raices_internal", value: employeeToken, url: admin, httpOnly: true }]);
      const employeePage = await employeeContext.newPage();
      await employeePage.goto(admin + "/central");
      await employeePage.getByRole("link", { name: "Notificaciones 2 sin leer" }).click();
      await expect(employeePage.getByRole("heading", { name: "Notificaciones" })).toBeVisible();
      expect(await employeePage.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
      const escalationNotice = employeePage.getByRole("listitem").filter({ hasText: "Escalaron un expediente a tu cargo" });
      await escalationNotice.getByRole("button", { name: "Marcar como leída" }).click();
      await expect(employeePage.getByRole("link", { name: "Notificaciones 1 sin leer" })).toBeVisible();
      const link = escalationNotice.getByRole("link", { name: tag + " Taller" });
      await expect(link).toHaveAttribute("href", "/central/application/" + identifiers.application);
      await link.click();
      await expect(employeePage.getByRole("heading", { name: tag + " Taller" })).toBeVisible();
      await expect(employeePage.getByRole("region", { name: "Seguimiento" }).getByRole("button")).toHaveCount(0);
      const readNotice = (await notifications(employeeToken)).find(notice => notice.kind === "escalated")!;
      expect(readNotice.readAt).not.toBeNull();
      expect((await markRead(readNotice.id, employeeToken)).status()).toBe(204);
    } finally {
      await employeeContext.close();
    }

    const deadlineButton = tracking.getByRole("button", { name: "Gestionar vencimiento" });
    await deadlineButton.click();
    const deadline = page.getByRole("form", { name: "Gestionar vencimiento" });
    await deadline.getByLabel("Fecha y hora de vencimiento").fill("2020-02-03T14:25");
    await deadline.getByRole("button", { name: "Guardar" }).click();
    await expect(deadline.getByRole("alert")).toContainText("motivo");
    await expect(deadline.getByLabel("Motivo")).toBeFocused();
    await expect(deadline.getByLabel("Fecha y hora de vencimiento")).toHaveValue("2020-02-03T14:25");
    await deadline.getByLabel("Motivo").fill("Fecha de revisión\nacordada.");
    await deadline.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByText("Fecha de revisión acordada.")).toBeVisible();
    expect((await read("application", a1)).entry.dueAt).toBe("2020-02-03T19:25:00.000Z");
    expect((await filtered("overdue", a1)).map(entry => entry.id)).toEqual([identifiers.application]);

    const catalog = await read("catalog", employeeToken);
    expect(catalog.actions).toEqual(["deadline"]);
    const dueAt = new Date(Date.now() + 24 * 60 * 60_000 + 6000).toISOString();
    const concurrent = await Promise.all([
      change("catalog", employeeToken, catalog, { action: "deadline", dueAt, reason: "Se fija el plazo de atención." }),
      change("catalog", a1, catalog, { action: "deadline", dueAt, reason: "Guardado simultáneo de supervisión." }),
    ]);
    expect(concurrent.map(response => response.status()).sort()).toEqual([200, 409]);
    const scheduled = await read("catalog", employeeToken);
    expect(scheduled.events).toHaveLength(1);
    expect(scheduled.entry).toMatchObject({ dueAt });
    await expect(await change("catalog", a1, scheduled, {
      action: "assign", responsibleId: employee.id, reason: "Responsable del plazo de catálogo.",
    })).toBeOK();
    const deadlines = async (token: string) => (await notifications(token)).filter(notice => notice.kind === "due_soon");
    expect(await deadlines(employeeToken)).toEqual([]);
    await expect.poll(() => deadlines(employeeToken), { timeout: 12_000 }).toMatchObject([{
      source: "catalog", caseId: identifiers.catalog, dueAt, readAt: null,
    }]);
    expect((await filtered("soon", a1)).map(entry => entry.id)).toEqual([identifiers.catalog]);
    const [reminder] = await deadlines(employeeToken);
    expect((await markRead(reminder.id, employeeToken)).status()).toBe(204);
    expect(await deadlines(employeeToken)).toMatchObject([{ id: reminder.id, readAt: expect.any(String) }]);

    await expect(await change("catalog", a1, await read("catalog", a1), {
      action: "assign", responsibleId: reviewer.id, reason: "El supervisor asume el plazo.",
    })).toBeOK();
    expect(await deadlines(employeeToken)).toEqual([]);
    expect(await deadlines(a1)).toMatchObject([{ id: reminder.id, readAt: null }]);

    await expect(await request.post(api + "/internal/staff/" + employee.id, { headers: auth(a1), data: {
      active: true, revision: 1, permissions: permissions.filter(permission => permission !== "catalog.deadline"), reason: "Retirar gestión de vencimientos.",
    } })).toBeOK();
    expect((await change("catalog", employeeToken, scheduled, { action: "deadline", dueAt: null, reason: "Permiso retirado." })).status()).toBe(403);
    expect((await read("catalog", employeeToken)).actions).toEqual([]);
    await db.supplierCatalogRequest.update({ where: { id: identifiers.catalog },
      data: { status: "declined", reviewedAt: new Date(), reviewedBy: reviewer.id, decision: "Cierre ficticio" } });
    expect((await filtered("soon", a1))).toEqual([]);
    expect(await deadlines(a1)).toEqual([]);
    expect((await read("catalog", employeeToken)).entry).toMatchObject({ status: "declined", alert: null, dueAt });

    const pqrs = await read("pqrs", a1);
    await expect(await change("pqrs", a1, pqrs, { action: "assign", responsibleId: staffIds[1], reason: "Asignación al equipo de atención." })).toBeOK();
    const assignedPqrs = await read("pqrs", a1);
    expect(assignedPqrs.entry).toMatchObject({ reference, status: "filed", responsible: employeeName, priority: "normal" });
    expect(assignedPqrs.events).toHaveLength(1);
    expect(assignedPqrs.events[0]).toMatchObject({ action: "pqrs_activity", previous: { assignee: null }, next: { assignee: employeeName } });
    expect(await db.pqrsCase.findUnique({ where: { id: identifiers.pqrs }, select: { assigneeId: true, revision: true } }))
      .toEqual({ assigneeId: staffIds[1], revision: 1 });
    expect(await db.pqrsActivity.count({ where: { caseId: identifiers.pqrs } })).toBe(1);
    expect((await change("pqrs", a1, pqrs, { action: "escalate", escalated: true, reason: "Versión previa a la asignación." })).status()).toBe(409);
    await expect(await change("pqrs", a1, assignedPqrs, { action: "escalate", escalated: true, reason: "Escalamiento por seguimiento." })).toBeOK();
    const elevated = await read("pqrs", a1);
    await expect(await change("pqrs", a1, elevated, { action: "escalate", escalated: false, reason: "Seguimiento completado." })).toBeOK();
    const finalPqrs = await read("pqrs", a1);
    expect(finalPqrs.entry).toMatchObject({ status: "filed", escalated: false });
    expect(finalPqrs.events.map(event => event.action)).toEqual(["escalate", "escalate", "pqrs_activity"]);
    expect(finalPqrs.events[0]).toMatchObject({ previous: true, next: false });
    expect(finalPqrs.entry.reference).toBe(reference);
    expect((await notifications(employeeToken)).filter(notice => notice.caseId === identifiers.pqrs))
      .toEqual(expect.arrayContaining([expect.objectContaining({ kind: "assigned" }), expect.objectContaining({ kind: "escalated" })]));
    const supportToken = randomBytes(32).toString("hex");
    await db.pqrsStaffSession.create({ data: {
      staffId: staffIds[0], expiresAt: new Date(Date.now() + 600_000),
      tokenDigest: createHash("sha256").update(supportToken).digest("hex"),
    } });
    const supportAction = {
      requestId: randomUUID(), revision: finalPqrs.pqrsRevision, status: "filed", priority: "normal",
      assigneeId: staffIds[0], note: "El supervisor recibe el expediente desde Atención.",
    };
    for (let retry = 0; retry < 2; retry++) {
      await expect(await request.post(api + "/support/inbox/" + identifiers.pqrs + "/activities", {
        headers: auth(supportToken), data: supportAction,
      })).toBeOK();
    }
    expect((await notifications(a1)).filter(notice => notice.caseId === identifiers.pqrs))
      .toMatchObject([{ kind: "assigned", reference }]);
    await db.pqrsStaff.update({ where: { id: staffIds[1] }, data: { active: false } });
    expect((await notifications(employeeToken)).some(notice => notice.source === "pqrs")).toBe(false);

    await deadlineButton.click();
    await deadline.getByLabel("Fecha y hora de vencimiento").fill("");
    await deadline.getByLabel("Motivo").fill("Se retira la fecha acordada.");
    await deadline.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByText("Se retira la fecha acordada.")).toBeVisible();
    expect(await filtered("overdue", a1)).toEqual([]);
    const cleared = await read("application", a1);
    expect(cleared.events[0]).toMatchObject({ action: "deadline", previous: "2020-02-03T19:25:00.000Z", next: null });
    await expect(await change("application", a1, cleared, { action: "assign", responsibleId: null, reason: "Termina el encargo." })).toBeOK();
    expect((await read("application", a1)).events[0]).toMatchObject({
      action: "assign", previous: { id: employee.id }, next: null, reason: "Termina el encargo.",
    });
    await expect(await request.post(api + "/internal/staff/" + employee.id, { headers: auth(a1), data: {
      active: true, revision: 2, permissions: ["catalog.read", "pqrs.read"], reason: "Retirar consulta de postulaciones.",
    } })).toBeOK();
    expect((await notifications(employeeToken)).some(notice => notice.source === "application")).toBe(false);
    expect((await markRead(appNotices[0].id, employeeToken)).status()).toBe(404);
    expect((await request.get(path("application"), { headers: auth(employeeToken) })).status()).toBe(403);
  } finally {
    try {
      await db.$transaction(async tx => {
        const caseIds = [...Object.values(identifiers).filter(Boolean), draftId];
        await tx.internalCaseEvent.deleteMany({ where: { caseId: { in: caseIds } } });
        await tx.internalCaseManagement.deleteMany({ where: { caseId: { in: caseIds } } });
        if (identifiers.pqrs) {
          await tx.pqrsActivity.deleteMany({ where: { caseId: identifiers.pqrs } });
          await tx.pqrsCase.deleteMany({ where: { id: identifiers.pqrs } });
        }
        await tx.pqrsStaff.deleteMany({ where: { id: { in: staffIds } } });
        await tx.supplierApplication.deleteMany({ where: { id: identifiers.application } });
        await tx.supplierCatalogRequest.deleteMany({ where: { id: { in: [identifiers.catalog, draftId] } } });
        await tx.internalStaffEvent.deleteMany({ where: { customerId: { in: accounts } } });
        await tx.internalStaffAccess.deleteMany({ where: { customerId: { in: accounts } } });
        await tx.catalogCreator.deleteMany({ where: { customerId: { in: accounts } } });
        await tx.customer.deleteMany({ where: { id: { in: accounts } } });
      });
    } finally {
      await db.$disconnect();
    }
  }
});

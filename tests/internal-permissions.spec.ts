import { createHash, randomBytes, randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { expect, test } from "@playwright/test";
import type { InternalProfile, InternalRole, InternalStaffDirectory } from "../packages/shared/internal-permissions";
import type { InternalInbox } from "../packages/shared/internal-inbox";
import { admin, api, openDemoDatabase } from "./fixtures/supplier-journey";

test.skip(process.env.CCRAICES_INTERNAL_PERMISSIONS_E2E !== "1", "Ejecuta pnpm test:internal-permissions con la base demo local.");

test("A1 y A2 administran empleados y los permisos se revocan en sesiones abiertas", async ({ page, context, request }) => {
  test.setTimeout(120_000);
  const db = openDemoDatabase();
  const tag = "Permisos E2E " + randomBytes(5).toString("hex");
  const accounts: string[] = [];
  const applications: string[] = [];
  const caseSubject = tag + " PQRS";
  const catalogId = randomUUID();
  let caseId: string | undefined;
  let staffId: string | undefined;
  const digest = (token: string) => createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + 20 * 60_000);
  const auth = (token: string) => ({ authorization: "Bearer " + token });

  async function account(label: string, role?: InternalRole) {
    const email = (tag + " " + label).toLowerCase().replaceAll(" ", "-") + "@example.test";
    const internal = randomBytes(32).toString("hex");
    const storefront = randomBytes(32).toString("hex");
    const { id, name } = await db.customer.create({ data: {
      name: label + " " + tag, email, googleFirebaseUid: email,
      internalStaff: role ? { create: { role } } : undefined,
      sessions: { create: [{ tokenDigest: digest(internal), expiresAt, audience: "internal" },
        { tokenDigest: digest(storefront), expiresAt, audience: "storefront" }] },
    }, select: { id: true, name: true } });
    accounts.push(id);
    return { id, email, name, internal, storefront };
  }

  try {
    const a1 = await account("A1", "a1");
    const a2 = await account("A2", "a2");
    const employee = await account("Empleado");
    const applicant = await account("Proveedor");
    const secondApplicant = await account("Otro proveedor");
    const profile = (token: string) => request.get(api + "/internal/me", { headers: auth(token) });
    const inbox = (token: string) => request.get(api + "/internal/inbox", { headers: auth(token), params: { q: tag } });
    const update = (token: string, id: string, data: object) => request.post(api + "/internal/staff/" + id, { headers: auth(token), data });
    const stage = (token: string, id: string) => request.post(api + "/internal/applications/" + id, {
      headers: auth(token), data: { action: "approve", reason: "Revisión ficticia." },
    });
    const catalog = (action: "approve" | "publish") => request.post(api + "/catalog-admin/requests/" + catalogId, {
      headers: auth(employee.storefront), data: { action },
    });
    for (const [index, provider] of [applicant, secondApplicant].entries()) {
      const created = await db.supplierApplication.create({ data: {
        customerId: provider.id, requestId: randomUUID(), businessName: tag + " Taller " + (index + 1), reason: "Postulación ficticia",
      }, select: { id: true } });
      applications.push(created.id);
    }
    const store = await db.store.findUniqueOrThrow({ where: { slug: "ruben" }, select: { id: true } });
    await db.supplierCatalogRequest.create({ data: {
      id: catalogId, storeId: store.id, customerId: applicant.id, kind: "SOL-01", status: "submitted",
      submittedAt: new Date(), proposal: { name: tag + " Producto" },
    } });
    const filed = await request.post(api + "/support/cases", { data: {
      requestKey: randomUUID(), kind: "petition", name: "Cliente ficticio", email: applicant.email,
      subject: caseSubject, description: "Expediente ficticio para probar la revocación.", acceptedDemoConditions: true,
    } });
    await expect(filed).toBeOK();
    const { reference } = await filed.json();
    caseId = (await db.pqrsCase.findUniqueOrThrow({ where: { number: BigInt(reference.slice(4)) }, select: { id: true } })).id;
    const pqrsToken = randomBytes(32).toString("hex");
    staffId = (await db.pqrsStaff.create({ data: {
      email: employee.email, name: employee.name, passwordHash: "Cuenta ficticia sin ingreso por contraseña", internalCustomerId: employee.id,
      sessions: { create: { tokenDigest: digest(pqrsToken), expiresAt } },
    }, select: { id: true } })).id;
    const pqrsPath = api + "/support/inbox/" + caseId;
    const record = (revision: number, status = "filed") => request.post(pqrsPath + "/activities", { headers: auth(pqrsToken), data: {
      requestId: randomUUID(), revision, status, priority: "normal", assigneeId: null, note: "Comentario ficticio.",
    } });

    expect((await profile(employee.internal)).status()).toBe(403);
    expect((await stage(a2.internal, applications[0])).status()).toBe(403);
    expect((await profile(a2.internal).then(response => response.json()) as InternalProfile).canManageStaff).toBe(true);

    await context.addCookies([{ name: "raices_internal", value: a1.internal, url: admin, httpOnly: true }]);
    await page.goto(admin + "/equipo");
    await page.getByLabel("Correo de la cuenta Raíces").fill(employee.email);
    await page.getByLabel("Motivo del alta").fill("Alta de prueba sin permisos");
    await page.getByRole("button", { name: "Dar de alta empleado" }).click();
    const member = page.getByRole("region", { name: employee.name, exact: true });
    await expect(member).toBeVisible();
    const initial = await profile(employee.internal);
    await expect(initial).toBeOK();
    expect((await initial.json() as InternalProfile).permissions).toEqual([]);
    expect((await (await inbox(employee.internal)).json() as InternalInbox).entries).toEqual([]);
    expect((await request.get(api + "/internal/staff", { headers: auth(employee.internal) })).status()).toBe(403);
    expect((await request.get(pqrsPath, { headers: auth(pqrsToken) })).status()).toBe(403);

    await member.getByText("Editar permisos", { exact: true }).click();
    for (const label of ["Consultar postulaciones", "Resolver postulaciones", "Consultar solicitudes de catálogo",
      "Revisar solicitudes de catálogo", "Consultar expedientes y adjuntos", "Registrar notas internas"]) {
      await member.getByRole("checkbox", { name: label, exact: true }).check();
    }
    await member.getByLabel("Motivo del cambio").fill("Delegar revisión y notas de prueba");
    await member.getByRole("button", { name: "Guardar permisos" }).click();
    await expect(member.getByRole("button", { name: "Guardar permisos" })).toBeEnabled();
    await expect.poll(async () => (await (await inbox(employee.internal)).json() as InternalInbox).entries.length).toBe(4);
    await expect(await stage(employee.internal, applications[0])).toBeOK();
    await expect(await catalog("approve")).toBeOK();
    expect((await catalog("publish")).status()).toBe(403);
    expect((await record(0, "in_review")).status()).toBe(403);
    await expect(await record(0)).toBeOK();

    const reduced = ["applications.read", "catalog.read", "pqrs.read"];
    await expect(await update(a2.internal, employee.id, { revision: 2, active: true, permissions: reduced, reason: "Revocar actuaciones delegadas" })).toBeOK();
    const sameSession = await profile(employee.internal);
    await expect(sameSession).toBeOK();
    expect((await sameSession.json() as InternalProfile).permissions).toEqual(reduced);
    expect((await stage(employee.internal, applications[1])).status()).toBe(403);
    expect((await catalog("approve")).status()).toBe(403);
    expect((await record(1)).status()).toBe(403);
    await expect(await request.get(pqrsPath, { headers: auth(pqrsToken) })).toBeOK();

    await expect(await update(a2.internal, employee.id, { revision: 3, active: false, permissions: reduced, reason: "Suspender acceso interno" })).toBeOK();
    expect((await profile(employee.internal)).status()).toBe(403);
    expect((await inbox(employee.internal)).status()).toBe(403);
    expect((await request.get(pqrsPath, { headers: auth(pqrsToken) })).status()).toBe(403);
    const directory = await request.get(api + "/internal/staff", { headers: auth(a1.internal) });
    await expect(directory).toBeOK();
    const history = (await directory.json() as InternalStaffDirectory).members.find(member => member.id === employee.id)?.history;
    expect(history?.[0]).toMatchObject({ actor: a2.name, reason: "Suspender acceso interno", active: false });
    expect(history?.[1]).toMatchObject({ actor: a2.name, reason: "Revocar actuaciones delegadas", permissions: reduced });
    expect(await db.customerSession.count({ where: { customerId: employee.id, audience: "internal" } })).toBe(1);

    await promisify(execFile)(process.execPath, ["--env-file=" + resolve(".env"),
      resolve("apps/api/dist/suppliers/manage-suppliers.js"), "internal-admin", a2.email, "suspend", "Fin de asignación de prueba"]);
    expect((await profile(a2.internal)).status()).toBe(403);
    expect(await db.customerSession.count({ where: { customerId: a2.id, audience: "internal" } })).toBe(1);
  } finally {
    try {
      await db.$transaction(async tx => {
        if (caseId) {
          await tx.pqrsActivity.deleteMany({ where: { caseId } });
          await tx.pqrsCase.deleteMany({ where: { id: caseId } });
        }
        if (staffId) await tx.pqrsStaff.deleteMany({ where: { id: staffId } });
        await tx.catalogAuditEvent.deleteMany({ where: { subjectId: catalogId, actorId: { in: accounts } } });
        await tx.supplierCatalogRequest.deleteMany({ where: { id: catalogId } });
        await tx.supplierApplication.deleteMany({ where: { id: { in: applications } } });
        await tx.internalStaffEvent.deleteMany({ where: { customerId: { in: accounts } } });
        await tx.internalStaffAccess.deleteMany({ where: { customerId: { in: accounts } } });
        await tx.customer.deleteMany({ where: { id: { in: accounts } } });
      });
    } finally { await db.$disconnect(); }
  }
});

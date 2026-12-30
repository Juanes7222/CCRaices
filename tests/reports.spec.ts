import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import type { SalesReport } from "../packages/shared/reports";
import { admin, api, openDemoDatabase, web } from "./fixtures/supplier-journey";

test.skip(process.env.CCRAICES_REPORTS_E2E !== "1", "Requiere los dos portales y la base demo local.");

test("Reportes compara períodos, limita las tiendas y exporta CSV y PDF", async ({ page, context, request, browser }) => {
  test.setTimeout(120_000);
  const db = openDemoDatabase();
  const accounts: string[] = [];
  const expiresAt = new Date(Date.now() + 20 * 60_000);
  async function session(internal: boolean) {
    const token = randomBytes(32).toString("hex");
    const email = randomUUID() + "@example.test";
    const { id } = await db.customer.create({ data: {
      name: "Andrea Torres", email, googleFirebaseUid: email,
      internalStaff: internal ? { create: { role: "a1" } } : undefined,
      sessions: { create: { tokenDigest: createHash("sha256").update(token).digest("hex"),
        expiresAt, audience: internal ? "internal" : "storefront" } },
    } });
    accounts.push(id);
    await context.addCookies([{ url: internal ? admin : web, name: internal ? "raices_internal" : "raices_customer_session", value: token }]);
    return { id, headers: { Authorization: "Bearer " + token } };
  }

  try {
    const manager = await session(true);
    const supplier = await session(false);
    const adminReport = (params = "") => request.get(api + "/internal/reports" + params, { headers: manager.headers });
    const supplierReport = () => request.get(api + "/supplier/orders/report?store=camilo", { headers: supplier.headers });
    expect((await supplierReport()).status()).toBe(403);
    expect((await adminReport("?days=500")).status()).toBe(400);
    expect((await request.get(api + "/internal/reports", { headers: supplier.headers })).status()).toBe(401);
    const store = await db.store.findUniqueOrThrow({ where: { slug: "ruben" } });
    const membership = await db.supplierMembership.create({ data: {
      storeId: store.id, customerId: supplier.id, permissions: ["orders"], invitedAt: new Date(),
      acceptedAt: new Date(), expiresAt,
    } });
    const response = await supplierReport();
    await expect(response).toBeOK();
    const scoped: SalesReport = await response.json();
    expect(scoped.store).toBe("ruben");
    expect(scoped.stores).toBeUndefined();
    expect(scoped.leaders).toEqual([]);
    expect(scoped.daily).toHaveLength(14);
    const filtered = await adminReport("?store=ruben");
    await expect(filtered).toBeOK();
    expect(await filtered.json()).toMatchObject(scoped);
    const paid = await db.orderConfirmation.findMany({ where: {
      order: { storeId: store.id, createdAt: { gte: new Date(scoped.daily[7].date + "T00:00:00-05:00") } },
      cancellation: null, simulatedPayments: { some: { outcome: "approved" } },
    }, select: { shippingQuote: { select: { subtotalCop: true } }, order: { select: { lines: { select: { quantity: true } } } } } });
    const current = scoped.daily.slice(7);
    expect(current.reduce((sum, day) => sum + day.paid, 0)).toBe(paid.length);
    expect(current.reduce((sum, day) => sum + day.sales, 0)).toBeCloseTo(paid.reduce((sum, row) => sum + Number(row.shippingQuote.subtotalCop), 0));
    expect(current.reduce((sum, day) => sum + day.units, 0)).toBe(paid.flatMap(row => row.order.lines).reduce((sum, line) => sum + line.quantity, 0));
    expect(Object.values(scoped.fulfillment).reduce((sum, n) => sum + n, 0)).toBe(paid.length);

    const global: SalesReport = await (await adminReport()).json();
    expect(global.daily).toHaveLength(14);
    const allPaid = await db.orderConfirmation.findMany({ where: {
      order: { createdAt: { gte: new Date(global.daily[7].date + "T00:00:00-05:00") } },
      cancellation: null, simulatedPayments: { some: { outcome: "approved" } },
    }, select: { shippingQuote: { select: { subtotalCop: true } } } });
    expect(global.payments.paid).toBe(allPaid.length);
    expect(global.daily.slice(7).reduce((sum, day) => sum + day.sales, 0))
      .toBeCloseTo(allPaid.reduce((sum, row) => sum + Number(row.shippingQuote.subtotalCop), 0));
    expect((await (await adminReport("?days=90")).json()).daily).toHaveLength(180);
    for (const invalid of ["from=2024-02-30&to=2024-03-01", "from=2024-01-01", "from=2024-01-01&to=2025-01-01",
      "from=2024-01-02&to=2024-01-01", "from=2999-01-01&to=2999-01-02", "days=7&from=2024-01-01&to=2024-01-02"]) {
      expect((await adminReport("?" + invalid)).status()).toBe(400);
    }
    const single: SalesReport = await (await adminReport("?from=" + current[3].date + "&to=" + current[3].date)).json();
    expect(single.daily).toEqual(global.daily.slice(9, 11));
    expect(single.payments.paid).toBe(global.daily[10].paid);
    const leapYear: SalesReport = await (await adminReport("?from=2024-01-01&to=2024-12-31")).json();
    expect(leapYear.daily).toHaveLength(732);
    expect(leapYear.daily[366].date).toBe("2024-01-01");
    expect(leapYear.daily.at(-1)?.date).toBe("2024-12-31");
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    for (const base of [admin, web]) {
      const hasSales = (base === admin ? global : scoped).daily.some(day => day.paid);
      const curve = page.locator(".recharts-area-curve").last();
      await page.setViewportSize({ width: 1440, height: 990 });
      await page.goto(base + (base === admin ? "/reportes" : "/proveedores/reportes"));
      await expect(page.getByRole("heading", { name: "Reportes", exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "Reportes", exact: true })).toHaveAttribute("aria-current", "page");
      const period = page.getByRole("button", { name: /^Período,/ });
      const picker = page.getByRole("dialog", { name: "Elegir período" });
      const apply = picker.getByRole("button", { name: "Aplicar fechas" });
      const day = (date: string) => picker.locator('[data-day="' + date + '"] button');
      const showDay = async (date: string) => {
        const [year, month] = date.split("-");
        await picker.getByLabel("Año", { exact: true }).selectOption(year);
        await picker.getByLabel("Mes", { exact: true }).selectOption(String(Number(month) - 1));
      };
      const state = page.getByRole("heading", { name: "Estado de los pedidos" }).locator("..");
      const paidSegment = state.locator('circle[data-state="Pagados"]');
      if ((base === admin ? global : scoped).payments.paid) {
        const bounds = (await paidSegment.locator("..").boundingBox())!;
        const ratio = (base === admin ? global : scoped).payments;
        const angle = Math.PI * ratio.paid / Object.values(ratio).reduce((sum, n) => sum + n, 0);
        await page.mouse.move(bounds.x + bounds.width * (.5 + .405 * Math.sin(angle)), bounds.y + bounds.height * (.5 - .405 * Math.cos(angle)));
        await expect(state.locator('[aria-hidden="true"] span')).toHaveText("Pagados");
        await page.mouse.move(1, 1);
        await expect(state.locator('[aria-hidden="true"] span')).toHaveCount(0);
      }
      const cancelled = state.getByRole("button", { name: /Cancelados/ });
      await cancelled.focus();
      await page.keyboard.press("Enter");
      await expect(state.locator('[aria-hidden="true"] span')).toHaveText("Cancelados");
      await page.keyboard.press("Escape");
      await expect(state.locator('[aria-hidden="true"] span')).toHaveCount(0);
      await period.click();
      await expect(picker.getByRole("grid")).toHaveCount(1);
      await picker.getByRole("button", { name: "Mes anterior" }).click();
      await picker.getByRole("button", { name: "Mes siguiente" }).click();
      await page.keyboard.press("Escape");
      await expect(period).toBeFocused();
      await period.press("Enter");
      await expect(picker.locator('[data-day] button:focus')).toHaveCount(1);
      await page.keyboard.press("Enter");
      await page.keyboard.press("ArrowLeft");
      await page.keyboard.press("Enter");
      await expect(picker.getByText("2 días", { exact: true })).toBeVisible();
      await picker.getByRole("button", { name: "Cancelar" }).click();
      if (hasSales) {
        await expect(curve).toBeVisible();
        await page.locator(".recharts-surface").first().hover();
        await expect(page.locator(".recharts-tooltip-wrapper")).toBeVisible();
        await page.mouse.move(0, 0);
      } else await expect(page.getByText("Aún no hay ventas en estos períodos")).toBeVisible();
      if (base === admin && global.leaders.length) {
        const leader = global.leaders[0];
        await page.getByRole("link", { name: leader.name, exact: true }).first().click();
        await expect(page.getByLabel("Tienda", { exact: true })).toHaveValue(leader.code);
        await page.getByLabel("Tienda", { exact: true }).selectOption("");
        await expect(page.getByLabel("Tienda", { exact: true })).toHaveValue("");
      }
      await page.getByRole("button", { name: /Unidades vendidas/ }).click();
      await expect(page.getByRole("heading", { name: /Unidades vendidas por día/ })).toBeVisible();
      await page.getByRole("button", { name: "Tabla", exact: true }).click();
      await expect(page.locator("tbody tr")).toHaveCount(7);
      await page.getByRole("button", { name: "Gráfica", exact: true }).click();
      await page.setViewportSize({ width: 375, height: 812 });
      if (hasSales) {
        await expect(curve).toBeVisible();
        await expect.poll(() => curve.evaluate(el => el.getBoundingClientRect().right)).toBeLessThan(375);
      }
      expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375);
      if (base === admin) {
        await page.getByLabel("Tienda", { exact: true }).selectOption("ruben");
        await expect(page).toHaveURL(/tienda=ruben/);
      } else await expect(page.getByLabel("Tienda", { exact: true })).toHaveCount(0);
      await period.click();
      await picker.getByRole("button", { name: "Últimos 30 días" }).click();
      await apply.click();
      await expect(page.getByRole("status")).toContainText("30 días anteriores");
      if (base === admin) await expect(page.getByLabel("Tienda", { exact: true })).toHaveValue("ruben");
      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: "Exportar CSV" }).click();
      const csv = await readFile(await (await download).path(), "utf8");
      expect(csv.split("\r\n")).toHaveLength(61);
      expect(csv.split("\r\n").slice(-7).map(row => row.split(";")[1])).toEqual(current.map(day => day.date));
      const from = current[1].date, to = current[5].date;
      await period.click();
      await showDay(to);
      await day(to).click();
      await expect(apply).toBeDisabled();
      await showDay(from);
      await day(from).hover();
      await expect(picker.getByText("5 días", { exact: true })).toBeVisible();
      await day(from).click();
      await expect(apply).toBeEnabled();
      expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375);
      await page.getByRole("button", { name: "Aplicar fechas" }).click();
      await expect(page.getByRole("status")).toContainText("5 días anteriores");
      if (base === admin) {
        await expect(page.getByLabel("Tienda", { exact: true })).toHaveValue("ruben");
        await page.getByLabel("Tienda", { exact: true }).selectOption("");
        await expect(page.getByLabel("Tienda", { exact: true })).toHaveValue("");
        await expect(page).toHaveURL(new RegExp("desde=" + from + "&hasta=" + to + "$"));
      }
      await page.getByRole("button", { name: /^Ventas/ }).click();
      const pdf = page.waitForEvent("download", { timeout: 15000 });
      await page.getByRole("button", { name: "Descargar PDF" }).click();
      const file = await pdf;
      expect(file.suggestedFilename()).toBe("ventas-" + (base === admin ? "raices" : "ruben") + "-" + from + "-" + to + ".pdf");
      expect((await readFile(await file.path())).subarray(0, 5).toString()).toBe("%PDF-");
      await page.setViewportSize({ width: 1440, height: 930 });
      await period.click();
      await showDay(current[3].date);
      await day(current[3].date).click();
      await day(current[3].date).click();
      await page.getByRole("button", { name: "Aplicar fechas" }).click();
      await expect(page.getByRole("status")).toContainText("el día anterior");
      await page.getByRole("button", { name: /Unidades vendidas/ }).click();
      const oneDay = page.waitForEvent("download");
      await page.getByRole("button", { name: "Exportar CSV" }).click();
      const data = await readFile(await (await oneDay).path(), "utf8");
      expect(data.split("\r\n").slice(1).map(row => Number(row.split(";")[4])))
        .toEqual((base === admin ? global : scoped).daily.slice(9, 11).map(d => d.units));
    }
    expect(errors).toEqual([]);
    const mobile = await browser.newContext({
      hasTouch: true, viewport: { width: 375, height: 812 }, locale: "es-CO", timezoneId: "America/Bogota",
      reducedMotion: "reduce", storageState: await context.storageState(),
    });
    try {
      const touch = await mobile.newPage();
      await touch.goto(web + "/proveedores/reportes?desde=2024-02-01&hasta=2024-02-29");
      await touch.getByRole("button", { name: /^Período,/ }).tap();
      const calendar = touch.getByRole("dialog");
      await calendar.locator('[data-day="2024-02-29"] button').tap();
      await calendar.getByRole("button", { name: "Mes siguiente" }).tap();
      await calendar.locator('[data-day="2024-03-03"] button').tap();
      await expect(calendar.getByText("4 días", { exact: true })).toBeVisible();
      await calendar.getByRole("button", { name: "Aplicar fechas" }).tap();
      await expect(touch).toHaveURL(/desde=2024-02-29&hasta=2024-03-03/);
      const legend = touch.getByRole("button", { name: /Pendientes de pago/ });
      await legend.tap();
      await expect(legend).toHaveAttribute("aria-pressed", "true");
      await expect(touch.locator('[aria-hidden="true"] span').filter({ hasText: "Pendientes de pago" })).toBeVisible();
      await legend.tap();
      await expect(legend).toHaveAttribute("aria-pressed", "false");
    } finally {
      await mobile.close();
    }

    await db.internalStaffAccess.update({ where: { customerId: manager.id }, data: { role: "a2" } });
    await expect(await adminReport()).toBeOK();
    await db.internalStaffAccess.update({ where: { customerId: manager.id }, data: { role: "employee" } });
    expect((await adminReport()).status()).toBe(403);
    await db.supplierMembership.update({ where: { id: membership.id }, data: { revokedAt: new Date() } });
    expect((await supplierReport()).status()).toBe(403);
  } finally {
    await db.internalStaffAccess.deleteMany({ where: { customerId: { in: accounts } } });
    await db.customer.deleteMany({ where: { id: { in: accounts } } });
    await db.$disconnect();
  }
});

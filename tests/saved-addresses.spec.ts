import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import type { SavedCustomerAddress } from "../packages/shared/customers";
import type { OrderSummary } from "../packages/shared/orders";
import { api, readPublicCatalog } from "./fixtures/public-catalog";

const web = "http://127.0.0.1:3000";
const addresses = api + "/customers/me/addresses";

test("El cliente administra sus direcciones y reutiliza la predeterminada en el envío", async ({ page, browser, request }) => {
  test.setTimeout(60_000);
  const { products } = await readPublicCatalog(request);
  const bag = products.find(item => item.sku === "ruben-01");
  if (!bag?.weight || !bag.packedWeight) throw new Error("Publica el bolso de prueba para verificar el envío.");
  const productUrl = web + `/productos/${bag.sku}`;

  async function register() {
    const credentials = { email: `${randomUUID()}@example.com`, password: randomUUID() };
    const response = await request.post(api + "/customers/register", { data: { ...credentials, name: "Cliente de prueba" } });
    await expect(response).toBeOK();
    const { token } = await response.json();
    return { token: String(token), credentials };
  }

  async function checkout(target: Page) {
    await target.goto(productUrl);
    await target.getByRole("button", { name: "Agregar al carrito", exact: true }).click();
    const dialog = target.getByRole("dialog");
    await dialog.getByRole("button", { name: "Comprar esta tienda" }).click();
    return dialog;
  }

  async function list(headers: Record<string, string>): Promise<SavedCustomerAddress[]> {
    const response = await request.get(addresses, { headers });
    await expect(response).toBeOK();
    return response.json();
  }

  const account = await register();
  const headers = { Authorization: `Bearer ${account.token}` };
  const other = await register();
  const otherHeaders = { Authorization: `Bearer ${other.token}` };
  const secondContext = await browser.newContext({ reducedMotion: "reduce" });
  page.setDefaultTimeout(10_000);
  secondContext.setDefaultTimeout(10_000);
  let secondHeaders: Record<string, string> | undefined;
  try {
    expect((await request.get(addresses)).status()).toBe(401);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.context().addCookies([{ name: "raices_customer_session", value: account.token, url: web }]);
    const dialog = await checkout(page);
    const line = "Calle de prueba 10 # 12-34";
    await dialog.getByRole("combobox", { name: "Departamento", exact: true }).selectOption("05");
    await dialog.getByRole("combobox", { name: "Municipio", exact: true }).selectOption("05001");
    await dialog.getByLabel("Dirección de entrega").fill(line);
    await dialog.getByLabel("Complemento (opcional)").fill("Apartamento 202");
    await dialog.getByLabel("Valor cotizado (COP)").fill("21800");
    await dialog.getByRole("button", { name: "Revisar total" }).click();
    const save = dialog.getByRole("checkbox", { name: /Guardar como dirección predeterminada/ });
    await expect(save).not.toBeChecked();
    await save.check();
    await dialog.getByRole("checkbox", { name: /acepto las condiciones/ }).check();
    await dialog.getByRole("button", { name: "Confirmar pedido de prueba" }).click();
    await expect(dialog.getByRole("heading", { name: "Pedido de prueba registrado" })).toBeVisible();

    const [first] = await list(headers);
    expect(first).toMatchObject({ departmentCode: "05", municipalityCode: "05001", addressLine: line, addressDetails: "Apartamento 202", isDefault: true });
    expect(await list(otherHeaders)).toEqual([]);
    expect((await request.delete(`${addresses}/${first.id}`, { headers: otherHeaders })).status()).toBe(404);

    await page.goto(web + "/mi-cuenta");
    await page.getByText("Direcciones guardadas", { exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Mis direcciones" })).toBeVisible();
    await page.getByRole("button", { name: "Agregar dirección", exact: true }).click();
    const editor = page.getByRole("form", { name: "Agregar dirección" });
    await editor.getByRole("combobox", { name: "Departamento", exact: true }).selectOption("76");
    await editor.getByRole("combobox", { name: "Municipio", exact: true }).selectOption("76001");
    const original = "Carrera de prueba 8 # 20-30";
    const locality = "Santiago de Cali, Valle del Cauca";
    await editor.getByLabel("Dirección de entrega").fill(original);
    await editor.getByRole("button", { name: "Guardar dirección", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText("Dirección agregada.");
    expect((await list(headers)).map(({ addressLine, isDefault }) => [addressLine, isDefault])).toEqual([[line, true], [original, false]]);

    await page.getByRole("button", { name: `Usar como predeterminada ${original} · ${locality}` }).click();
    const row = page.getByRole("listitem").filter({ hasText: original });
    await expect(row.getByText("Predeterminada", { exact: true })).toBeVisible();
    const [selected] = await list(headers);
    expect(selected).toMatchObject({ addressLine: original, isDefault: true });
    expect((await request.put(`${addresses}/${selected.id}/default`, { headers: otherHeaders })).status()).toBe(404);

    const secondLine = "Carrera de prueba 8 # 21-32";
    await row.getByRole("button", { name: `Editar dirección ${original} · ${locality}` }).click();
    const edit = page.getByRole("form", { name: "Editar dirección" });
    await expect(edit.getByLabel("Dirección de entrega")).toHaveValue(original);
    await edit.getByLabel("Dirección de entrega").fill(secondLine);
    await edit.getByLabel("Complemento (opcional)").fill("Interior 5");
    await edit.getByRole("button", { name: "Guardar dirección", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText("Dirección actualizada.");
    const [updated] = await list(headers);
    expect(updated).toMatchObject({ id: selected.id, isDefault: true, addressLine: secondLine, addressDetails: "Interior 5" });

    const login = await request.post(api + "/customers/login", { data: account.credentials });
    await expect(login).toBeOK();
    const { token } = await login.json();
    secondHeaders = { Authorization: `Bearer ${token}` };
    await secondContext.addCookies([{ name: "raices_customer_session", value: token, url: web }]);
    const returning = await secondContext.newPage();
    const saved = await checkout(returning);
    const choices = saved.getByRole("combobox", { name: "Direcciones guardadas", exact: true });
    const municipality = saved.getByRole("combobox", { name: "Municipio", exact: true });
    await expect(saved.getByLabel("Dirección de entrega")).toHaveValue(secondLine);
    await expect(saved.getByLabel("Complemento (opcional)")).toHaveValue("Interior 5");
    await expect(municipality).toHaveValue("76001");
    await choices.selectOption(first.id);
    await expect(saved.getByLabel("Dirección de entrega")).toHaveValue(line);
    await expect(saved.getByLabel("Complemento (opcional)")).toHaveValue("Apartamento 202");
    await expect(municipality).toHaveValue("05001");
    await saved.getByLabel("Valor cotizado (COP)").fill("21800");
    await saved.getByRole("button", { name: "Revisar total" }).click();
    await expect(saved.getByRole("heading", { name: "Medellín, Antioquia" })).toBeVisible();
    await expect(saved.getByText(line, { exact: true })).toBeVisible();
    await saved.getByRole("button", { name: "Editar envío" }).click();
    await choices.selectOption("");
    await expect(saved.getByLabel("Dirección de entrega")).toHaveValue("");
    await expect(saved.getByRole("combobox", { name: "Departamento", exact: true })).toHaveValue("");

    await returning.goto(web + "/mi-cuenta");
    await returning.setViewportSize({ width: 375, height: 812 });
    await expect(returning.getByRole("button", { name: /Direcciones guardadas/ })).toContainText(secondLine);
    await returning.getByText("Direcciones guardadas", { exact: true }).click();
    const remove = returning.getByRole("button", { name: `Eliminar dirección ${secondLine} · Interior 5 · ${locality}` });
    await remove.click();
    await expect(returning.getByRole("dialog", { name: "¿Eliminar dirección?" })).toContainText(secondLine);
    await returning.keyboard.press("Escape");
    await expect(remove).toBeFocused();
    await remove.click();
    await returning.getByRole("button", { name: "Eliminar", exact: true }).click();
    await expect(returning.getByRole("status")).toHaveText("Dirección eliminada.");
    await expect(remove).toHaveCount(0);
    expect(await list(headers)).toEqual([first]);
  } finally {
    const orders = await request.get(api + "/orders", { headers });
    if (orders.ok()) {
      for (const order of await orders.json() as OrderSummary[]) {
        if (order.status === "pending_payment") await request.post(`${api}/orders/${order.id}/cancel-reservation`, { headers });
      }
    }
    for (const address of await list(headers)) await request.delete(`${addresses}/${address.id}`, { headers });
    for (const session of [headers, otherHeaders, secondHeaders]) {
      if (session) await request.post(api + "/customers/logout", { headers: session });
    }
    await secondContext.close();
  }
});

import { test, expect } from "@playwright/test";

const web = "http://127.0.0.1:3000";
const api = "http://127.0.0.1:3001";
const carriers = [
  ["Servientrega", "https://www.servientrega.com/wps/portal/cotizador"],
  ["Inter Rapidísimo", "https://www3.interrapidisimo.com/SitioCotizador/"],
  ["Coordinadora", "https://ws.coordinadora.com/cotizadorfp/"],
];

test("LOG-01/02/03 Cotizar dos bolsos sin mezclar el carrito", async ({ page, context }) => {
  const dialog = page.getByRole("dialog");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const add = async (sku: string) => {
    await page.getByRole("searchbox").fill(sku);
    await expect(page.locator(".piece")).toHaveCount(1);
    await page.locator(".piece > a").click();
    await button("Agregar al carrito").click();
  };
  await page.goto(web);
  await page.getByRole("link", { name: "Catálogo", exact: true }).click();
  await add("camilo-01");
  await button("Explorar catálogo").click();
  await add("ruben-01");
  await button("Sumar Bolso de cuero").click();
  const groups = dialog.locator(".cart-group");
  const bags = groups.filter({ hasText: "Bolso de cuero" });
  await expect(groups).toHaveCount(2);
  await bags.getByText("Comprar esta tienda").click();
  await expect(dialog).not.toContainText("Camiseta estampada");
  await dialog.getByText("Pesos y preparación").click();
  await expect(dialog.getByText("1,30 kg")).toBeVisible();
  await expect(dialog.getByText(/Los pesos indicados son aproximados/)).toBeVisible();
  await dialog.getByText("Pesos y preparación").click();
  await expect(dialog).toContainText("1,70 kg");
  await expect(dialog).toContainText("240.000");
  const freight = dialog.getByLabel("Envío (COP)");
  const town = dialog.getByLabel("Municipio");
  await dialog.getByLabel("Departamento").fill("Antioquia");
  await town.fill("Medellín");

  // Check the actual popup destination without transmitting any data to a carrier.
  for (const [name, url] of carriers) {
    await context.route(url, route => route.fulfill({ contentType: "text/html", body: "Cotizador" }));
    await dialog.getByRole("combobox", { name: "Transportadora" }).selectOption(name);
    await expect(freight).toHaveValue("");
    const popup = context.waitForEvent("page");
    await dialog.getByRole("link", { name: "Cotizar envío" }).click();
    const tab = await popup;
    await expect(tab).toHaveURL(url);
    expect(await tab.evaluate(() => window.opener === null)).toBe(true);
    await tab.close();
    await expect(town).toHaveValue("Medellín");
    await freight.fill("17500");
  }

  await town.fill("Envigado");
  await expect(freight).toHaveValue("");
  await dialog.getByText("Medidas, bultos y valor declarado").click();
  await freight.fill("17500");
  await dialog.getByLabel("Largo (cm)").fill("45");
  await expect(freight).toHaveValue("");
  await freight.fill("17500");
  await button("Revisar total").click();
  await expect(dialog.getByRole("alert")).toContainText("tres medidas");
  await dialog.getByLabel("Ancho (cm)").fill("20");
  await dialog.getByLabel("Alto (cm)").fill("17");
  await dialog.getByLabel("Referencia (opcional)").fill("DEMO-LOG-02");
  await freight.fill("17500");
  await button("Revisar total").click();
  await expect(dialog).toContainText("257.500");
  await dialog.getByText("Datos de la cotización").click();
  await expect(dialog).toContainText("DEMO-LOG-02");
  await expect(dialog).toContainText("45 × 20 × 17 cm");
  await button("Volver a cotizar").click();
  await expect(freight).toHaveValue("");
  await expect(town).toHaveValue("Envigado");
  await button("Volver").click();
  await expect(groups).toHaveCount(2);
  await expect(groups.filter({ hasText: "Camiseta estampada" })).toContainText("89.000");
  await bags.getByLabel("Restar Bolso de cuero").click();
  await bags.getByText("Comprar esta tienda").click();
  await expect(freight).toHaveValue("");
  await expect(dialog).not.toContainText("257.500");
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 760 });
    expect(await dialog.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
  }
});

test("La API rechaza cruces de tienda, stock acumulado y datos manipulados", async ({ request }) => {
  const bag = { sku: "ruben-01", count: 2, variant: "Estándar", price: 120000, weight: "0.65", packedWeight: "0.85" };
  const shirt = { sku: "camilo-01", count: 1, variant: "M", price: 89000, weight: "0.22", packedWeight: "0.34" };
  const data = {
    storeId: "ruben", department: "Antioquia", municipality: "Medellín", lines: [bag],
    carrier: "Servientrega", freightCop: 17500,
  };
  const post = (values: object) => request.post(api + "/shipping/quote", { data: { ...data, ...values } });
  for (const invalid of [
    { lines: [shirt, bag] }, { lines: [{ ...bag, count: 0.5 }] }, { lines: [{ ...bag, variant: "Personalizado" }] },
    { carrier: "Otro" }, { freightCop: 0 }, { freightCop: -1 }, { freightCop: null }, { freightCop: 1.5 },
    { dimensionsCm: { length: 10 } }, { totalCop: 1 },
  ]) expect((await post(invalid)).status()).toBe(400);
  for (const stale of [
    { lines: [{ ...bag, price: 1 }] }, { lines: [{ ...bag, packedWeight: "0.25" }] },
    { lines: [bag, { ...bag, count: 3 }] },
    { storeId: "camilo", lines: [{ ...shirt, count: 4 }, { ...shirt, variant: "S" }] },
  ]) expect((await post(stale)).status()).toBe(409);
});

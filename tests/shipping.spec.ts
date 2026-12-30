import { test, expect } from "@playwright/test";
import { api, readPublicCatalog } from "./fixtures/public-catalog";

const web = "http://127.0.0.1:3000";
const carriers = [
  ["Servientrega", "https://www.servientrega.com/wps/portal/cotizador"],
  ["Inter Rapidísimo", "https://www3.interrapidisimo.com/SitioCotizador/"],
  ["Coordinadora", "https://ws.coordinadora.com/cotizadorfp/"],
];

test("LOG-01/02/03 Cotizar dos bolsos sin mezclar el carrito", async ({ page, context, request }) => {
  const { products } = await readPublicCatalog(request);
  const bag = products.find(product => product.sku === "ruben-01");
  const shirt = products.find(product => product.sku === "camilo-01");
  if (!bag?.weight || !bag.packedWeight || !shirt) throw new Error("La demo debe publicar el bolso y la camiseta de la cotización.");
  const subtotal = bag.price * 2;
  const cop = new Intl.NumberFormat("es-CO").format;
  const kilos = new Intl.NumberFormat("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 3 }).format;

  const dialog = page.getByRole("dialog");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const add = async (sku: string) => {
    await page.getByRole("searchbox").fill(sku);
    await page.locator(`.piece > a[href="/productos/${sku}"]`).click();
    await button("Agregar al carrito").click();
  };
  await page.goto(web);
  await page.getByRole("link", { name: "Catálogo", exact: true }).click();
  await add(shirt.sku);
  await dialog.getByRole("link", { name: "Explorar catálogo" }).click();
  await add(bag.sku);
  await button("Sumar " + bag.name).click();
  const groups = dialog.locator(".cart-group");
  const bags = groups.filter({ hasText: bag.name });
  await expect(groups).toHaveCount(2);
  await expect(bags.getByLabel("Cantidad de " + bag.name)).toHaveText("2");
  await expect(bags.locator(".cart-item > strong")).toContainText(cop(subtotal));
  await bags.getByText("Comprar esta tienda").click();
  const currentStep = dialog.locator('[aria-current="step"]');
  await expect(currentStep).toContainText("Envío");
  await expect(dialog).not.toContainText(shirt.name);
  await dialog.getByText("Pesos y preparación").click();
  const netWeight = dialog.getByText("Peso neto total", { exact: true }).locator("xpath=following-sibling::dd[1]");
  await expect(netWeight).toHaveText(kilos(Number(bag.weight) * 2) + " kg");
  await expect(dialog.getByText(/Los pesos indicados son aproximados/)).toBeVisible();
  await dialog.getByText("Pesos y preparación").click();
  const estimate = dialog.locator(".shipment-weight");
  await expect(estimate).toContainText(kilos(Number(bag.packedWeight) * 2) + " kg");
  await expect(estimate).toContainText(cop(subtotal));
  const department = dialog.getByRole("combobox", { name: "Departamento" });
  const town = dialog.getByRole("combobox", { name: "Municipio" });
  await expect(town).toBeDisabled();
  await department.selectOption("05");
  await town.selectOption("05001");
  await department.selectOption("76");
  await expect(town).toHaveValue("");
  await expect(town.locator('option[value="05001"]')).toHaveCount(0);
  await department.selectOption("05");
  await town.selectOption("05001");
  await expect(dialog.getByLabel("Envío (COP)")).toHaveCount(0);
  await dialog.getByLabel("Dirección de entrega").fill("Calle de prueba 10 # 12-34");

  // Check the actual popup destination without transmitting any data to a carrier.
  await dialog.getByText("Transportadora", { exact: true }).filter({ visible: true }).click();
  for (const [name, url] of carriers) {
    await context.route(url, route => route.fulfill({ contentType: "text/html", body: "Cotizador" }));
    await dialog.getByRole("combobox", { name: "Transportadora" }).selectOption(name);
    const popup = context.waitForEvent("page");
    await dialog.getByRole("link", { name: "Consultar cobertura" }).click();
    const tab = await popup;
    await expect(tab).toHaveURL(url);
    expect(await tab.evaluate(() => window.opener === null)).toBe(true);
    await tab.close();
    await expect(town).toHaveValue("05001");
  }

  await town.selectOption("05266");
  await dialog.getByText("Medidas, bultos y valor declarado").click();
  await dialog.getByLabel("Largo (cm)").fill("45");
  await button("Revisar total").click();
  await expect(dialog.getByRole("alert")).toContainText("tres medidas");
  await dialog.getByLabel("Ancho (cm)").fill("20");
  await dialog.getByLabel("Alto (cm)").fill("17");
  const response = await request.post(api + "/shipping/quote", { data: {
    storeId: bag.storeId, departmentCode: "05", municipalityCode: "05266", carrier: "Coordinadora",
    lines: [{ sku: bag.sku, variant: "Estándar", count: 2, price: bag.price, weight: bag.weight, packedWeight: bag.packedWeight }],
  } });
  await expect(response).toBeOK();
  const { totalCop, freightCop, source } = await response.json();
  expect(source).toBe("raices-settings");
  expect(freightCop).toBeGreaterThan(0);
  expect(totalCop).toBe(subtotal + freightCop);
  await button("Revisar total").click();
  await expect(dialog.locator(".shipment-summary")).toContainText(cop(totalCop));
  await expect(currentStep).toContainText("Revisión");
  await expect(dialog.locator(".quote-totals")).toContainText(cop(freightCop));
  await expect(dialog).toContainText("Calle de prueba 10 # 12-34");
  await expect(dialog.getByRole("heading", { name: "Envigado, Antioquia" })).toBeVisible();
  await dialog.getByText("Datos de la cotización").click();
  await expect(dialog).toContainText("45 × 20 × 17 cm");
  await button("Editar envío").click();
  await expect(currentStep).toContainText("Envío");
  await expect(dialog.getByLabel("Dirección de entrega")).toHaveValue("Calle de prueba 10 # 12-34");
  await expect(town).toHaveValue("05266");
  await button("Volver").click();
  await expect(groups).toHaveCount(2);
  await expect(groups.filter({ hasText: shirt.name }).locator(".cart-checkout")).toContainText(cop(shirt.price));
  await bags.getByLabel("Restar " + bag.name).click();
  await bags.getByText("Comprar esta tienda").click();
  await expect(estimate).toContainText(cop(bag.price));
  await expect(currentStep).toContainText("Envío");
  await expect(dialog.locator(".quote-totals")).toHaveCount(0);
  await expect(dialog.getByText("Total estimado")).toHaveCount(0);
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 760 });
    expect(await dialog.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
  }
});

test("La API rechaza cruces de tienda, stock acumulado y datos manipulados", async ({ request }) => {
  const bag = { sku: "ruben-01", count: 2, variant: "Estándar", price: 120000, weight: "0.65", packedWeight: "0.85" };
  const shirt = { sku: "camilo-01", count: 1, variant: "M", price: 89000, weight: "0.22", packedWeight: "0.34" };
  const data = {
    storeId: "ruben", departmentCode: "05", municipalityCode: "05001", lines: [bag],
    carrier: "Servientrega",
  };
  const post = (values: object) => request.post(api + "/shipping/quote", { data: { ...data, ...values } });
  for (const invalid of [
    { lines: [shirt, bag] }, { lines: [{ ...bag, count: 0.5 }] }, { lines: [{ ...bag, variant: "Personalizado" }] },
    { carrier: "Otro" }, { freightCop: 1 }, { municipalityCode: "76001" }, { departmentCode: "99" },
    { dimensionsCm: { length: 10 } }, { totalCop: 1 },
  ]) expect((await post(invalid)).status()).toBe(400);
  for (const stale of [
    { lines: [{ ...bag, price: 1 }] }, { lines: [{ ...bag, packedWeight: "0.25" }] },
    { lines: [bag, { ...bag, count: 3 }] },
    { storeId: "camilo", lines: [{ ...shirt, count: 4 }, { ...shirt, variant: "S" }] },
  ]) expect((await post(stale)).status()).toBe(409);
});

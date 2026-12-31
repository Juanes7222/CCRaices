import { randomUUID } from "node:crypto";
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
  const address = dialog.getByLabel("Dirección de entrega");
  const addressLine = "Calle de prueba 10 # 12-34";
  await address.fill(addressLine);
  const freight = dialog.getByLabel("Valor cotizado (COP)");
  const reference = dialog.getByLabel("Referencia de la cotización (opcional)");
  const freightCop = 21800;
  const carrierReference = "COOR-12345";
  await expect(freight).toHaveValue("");
  await button("Revisar total").click();
  await expect(freight).toBeFocused();
  await expect(currentStep).toContainText("Envío");

  // Check the actual popup destination without transmitting any data to a carrier.
  await dialog.getByText("Transportadora", { exact: true }).filter({ visible: true }).click();
  for (const [name, url] of carriers) {
    await context.route(url, route => route.fulfill({ contentType: "text/html", body: "Cotizador" }));
    await dialog.getByRole("combobox", { name: "Transportadora" }).selectOption(name);
    const popup = context.waitForEvent("page");
    await dialog.getByRole("link", { name: "Cotizar envío" }).click();
    const tab = await popup;
    await expect(tab).toHaveURL(url);
    expect(await tab.evaluate(() => window.opener === null)).toBe(true);
    await tab.close();
    await expect(town).toHaveValue("05001");
  }

  await town.selectOption("05266");
  await dialog.getByText("Medidas, bultos y valor declarado").click();
  await dialog.getByLabel("Largo (cm)").fill("45");
  const declared = dialog.getByLabel("Valor declarado (COP)");
  await declared.pressSequentially("10000");
  await expect(declared).toHaveValue("10.000");
  await declared.press("Home");
  await declared.press("ArrowRight");
  await declared.press("2");
  await expect(declared).toHaveValue("120.000");
  await freight.fill(String(freightCop));
  await button("Revisar total").click();
  await expect(dialog.getByRole("alert")).toContainText("tres medidas");
  await dialog.getByLabel("Ancho (cm)").fill("20");
  await dialog.getByLabel("Alto (cm)").fill("17");
  await expect(freight).toHaveValue("");
  await freight.fill(cop(freightCop));
  await expect(freight).toHaveValue(cop(freightCop));
  expect(await freight.evaluate((input: HTMLInputElement) => {
    const data = new FormData(input.form!);
    return { freight: data.get("freightCop"), declared: data.get("declaredCop") };
  })).toEqual({ freight: String(freightCop), declared: "120000" });
  await reference.fill(carrierReference);
  await button("Revisar total").click();
  await expect(dialog.locator(".shipment-summary")).toContainText(cop(subtotal + freightCop));
  await expect(currentStep).toContainText("Revisión");
  await expect(dialog.locator(".quote-totals")).toContainText(cop(freightCop));
  await expect(dialog).toContainText(addressLine);
  await expect(dialog.getByRole("heading", { name: "Envigado, Antioquia" })).toBeVisible();
  await dialog.getByText("Datos de la cotización").click();
  await expect(dialog).toContainText("45 × 20 × 17 cm");
  await expect(dialog.getByText("Valor declarado", { exact: true }).locator("xpath=following-sibling::dd[1]"))
    .toHaveText("$ 120.000 COP");
  await expect(dialog.getByText(carrierReference, { exact: true })).toBeVisible();
  await button("Editar envío").click();
  await expect(currentStep).toContainText("Envío");
  await expect(address).toHaveValue(addressLine);
  await expect(town).toHaveValue("05266");
  await expect(freight).toHaveValue(cop(freightCop));
  for (const change of [
    () => address.fill("Carrera de prueba 30 # 40-50"),
    () => town.selectOption("05001"),
    () => dialog.getByRole("combobox", { name: "Transportadora" }).selectOption("Servientrega"),
    () => dialog.getByLabel("Alto (cm)").fill("18"),
  ]) {
    await freight.fill(String(freightCop));
    await reference.fill(carrierReference);
    await change();
    await expect(freight).toHaveValue("");
    await expect(reference).toHaveValue("");
    await expect(dialog.locator(".quote-totals")).toHaveCount(0);
  }
  await button("Volver").click();
  await expect(groups).toHaveCount(2);
  await expect(groups.filter({ hasText: shirt.name }).locator(".cart-checkout")).toContainText(cop(shirt.price));
  await bags.getByLabel("Restar " + bag.name).click();
  await bags.getByText("Comprar esta tienda").click();
  await expect(estimate).toContainText(cop(bag.price));
  await expect(currentStep).toContainText("Envío");
  await expect(freight).toHaveValue("");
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
    addressLine: "Calle de prueba 10 # 12-34", carrier: "Servientrega", freightCop: 18200,
  };
  const post = (values: object) => request.post(api + "/shipping/quote", { data: { ...data, ...values } });
  for (const invalid of [
    { lines: [shirt, bag] }, { lines: [{ ...bag, count: 0.5 }] }, { lines: [{ ...bag, variant: "Personalizado" }] },
    { carrier: "Otro" }, { freightCop: undefined }, { freightCop: 0 }, { freightCop: -1 }, { freightCop: 12.5 },
    { freightCop: 1_000_000_000_000 }, { addressLine: "" }, { carrierReference: "x".repeat(121) },
    { municipalityCode: "76001" }, { departmentCode: "99" },
    { dimensionsCm: { length: 10 } }, { totalCop: 1 },
  ]) expect((await post(invalid)).status()).toBe(400);
  for (const stale of [
    { lines: [{ ...bag, price: 1 }] }, { lines: [{ ...bag, packedWeight: "0.25" }] },
    { lines: [bag, { ...bag, count: 3 }] },
    { storeId: "camilo", lines: [{ ...shirt, count: 4 }, { ...shirt, variant: "S" }] },
  ]) expect((await post(stale)).status()).toBe(409);
});

test("El pedido exige una cotización para la dirección confirmada y conserva su flete y referencia", async ({ request }) => {
  const { products } = await readPublicCatalog(request);
  const bag = products.find(product => product.sku === "ruben-01");
  if (!bag?.weight || !bag.packedWeight) throw new Error("Publica el bolso de prueba para verificar el envío.");

  const account = await request.post(api + "/customers/register", { data: {
    name: "Cliente de prueba", email: `${randomUUID()}@example.com`, password: randomUUID(),
  } });
  await expect(account).toBeOK();
  const { token } = await account.json();
  const headers = { Authorization: `Bearer ${token}` };
  const quoteRequest = {
    storeId: bag.storeId, departmentCode: "05", municipalityCode: "05266", carrier: "Coordinadora",
    addressLine: "Calle de prueba 10 # 12-34", addressDetails: "Apartamento 202", freightCop: 21800,
    lines: [{ sku: bag.sku, variant: "Estándar", count: 1, price: bag.price, weight: bag.weight, packedWeight: bag.packedWeight }],
  };
  const quote = (data: object) => request.post(api + "/shipping/quote", { data: { ...quoteRequest, ...data } });
  const confirm = (quoteId: string, addressDetails: string) => request.post(api + "/orders", { headers, data: {
    quoteId, addressLine: quoteRequest.addressLine, addressDetails, acceptedDemoConditions: true,
  } });
  let orderId: string | undefined;
  try {
    const original = await quote({});
    await expect(original).toBeOK();
    const before = await original.json();
    expect(before).toMatchObject({ source: "carrier-manual", freightCop: 21800 });
    expect(before.carrierReference).toBeUndefined();

    const changedDetails = "Apartamento 303";
    const stale = await confirm(before.id, changedDetails);
    await expect(stale).toBeOK();
    expect(await stale.json()).toEqual({ notice: expect.stringContaining("Vuelve a cotizar") });
    const orders = await request.get(api + "/orders", { headers });
    await expect(orders).toBeOK();
    expect(await orders.json()).toEqual([]);

    const adjusted = await quote({ addressDetails: changedDetails, freightCop: 24600, carrierReference: " C-24600 " });
    await expect(adjusted).toBeOK();
    const updated = await adjusted.json();
    const totalCop = bag.price + 24600;
    expect(updated).toMatchObject({ freightCop: 24600, carrierReference: "C-24600", totalCop });
    const response = await confirm(updated.id, changedDetails);
    await expect(response).toBeOK();
    const { order } = await response.json();
    orderId = order.id;
    expect(order).toMatchObject({ freightCop: 24600, totalCop });
    const detail = await request.get(`${api}/orders/${orderId}`, { headers });
    await expect(detail).toBeOK();
    expect(await detail.json()).toMatchObject({ freightCop: 24600, carrierReference: "C-24600", addressDetails: changedDetails });
  } finally {
    if (orderId) await request.post(`${api}/orders/${orderId}/cancel-reservation`, { headers });
    await request.post(api + "/customers/logout", { headers });
  }
});

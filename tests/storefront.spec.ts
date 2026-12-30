import { test, expect } from "@playwright/test";
import { readPublicCatalog } from "./fixtures/public-catalog";

const web = "http://127.0.0.1:3000";

test("La ficha conserva la identidad del taller y permite ampliar la foto sin perder la talla", async ({ page }) => {
  await page.goto(web + "/tiendas/luis");
  const cover = page.locator(".store-cover");
  const ink = await cover.evaluate(el => getComputedStyle(el).color);
  const shop = await cover.getByRole("heading").innerText();
  await page.locator(".piece > a").filter({ hasText: "Zapato formal Oxford" }).click();
  const seller = page.locator(".purchase .seller");
  await expect(seller).toContainText(shop);
  await expect(seller).toHaveCSS("color", ink);
  const size = page.getByRole("radio", { name: "38" });
  await size.check();
  const enlarge = page.getByRole("button", { name: /Ampliar foto/ });
  await enlarge.press("Enter");
  const photo = page.getByRole("dialog").getByRole("img");
  await expect(photo).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(photo).toBeHidden();
  await expect(enlarge).toBeFocused();
  await expect(size).toBeChecked();
});

test("Una tienda y sus productos tienen URL propia y conservan los filtros al volver", async ({ page, request }) => {
  const { products } = await readPublicCatalog(request);
  const storeProducts = products.filter(product => product.storeId === "ruben");
  const item = storeProducts.find(product => product.category);
  if (!item?.category) throw new Error("La demo debe tener un producto con categoría en Rubén y Cueros.");
  const category = item.category;
  const categoryProducts = storeProducts.filter(product => product.category === category).sort((a, b) => a.price - b.price);
  const expectedLinks = categoryProducts.map(product => "/productos/" + product.sku);
  const productLinks = page.locator(".piece > a");
  const categoryButton = page.getByRole("button", { name: category, exact: true });
  const order = page.getByLabel("Ordenar por");
  const productPath = "/productos/" + item.sku;

  await page.goto(web);
  await page.locator(".facade").filter({ hasText: "Rubén y Cueros" }).click();
  await expect(page).toHaveURL(web + "/tiendas/ruben");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(productLinks).toHaveCount(storeProducts.length);
  await categoryButton.click();
  await order.selectOption("menor");
  await expect.poll(() => productLinks.evaluateAll(links => links.map(link => link.getAttribute("href"))))
    .toEqual(expectedLinks);
  const filtered = page.url();
  await page.locator(`a[href="${productPath}"]`).click();
  await expect(page).toHaveURL(web + productPath);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(item.name);
  await page.getByRole("button", { name: "Favorito", exact: true }).click();
  await page.goBack();
  await expect(page).toHaveURL(filtered);
  await expect(productLinks).toHaveCount(categoryProducts.length);
  const card = page.locator(".piece").filter({ has: page.locator(`a[href="${productPath}"]`) });
  await expect(card.getByRole("button", { name: "Favorito, " + item.name, exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(order).toHaveValue("menor");
  await expect(categoryButton).toHaveAttribute("aria-pressed", "true");
});

test("La vista rápida permite elegir talla y cantidad sin perder la tienda en móvil", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(web + "/tiendas/luis");
  const dialog = page.getByRole("dialog");
  await page.getByLabel("Vista rápida de Zapato formal Oxford").click();
  await dialog.getByRole("radio", { name: "38" }).check();
  await dialog.getByLabel("Sumar una unidad").click();
  await dialog.getByText("Agregar al carrito").click();
  await expect(dialog.locator(".cart-item")).toContainText("38");
  await expect(dialog.locator(".cart-checkout")).toContainText("490.000");
  await dialog.getByLabel("Cerrar").click();
  await expect(page).toHaveURL(web + "/tiendas/luis");
  await page.getByRole("link", { name: "Tienda siguiente" }).click();
  await expect(page).toHaveURL(web + "/tiendas/laura");
  await page.locator(".mobile-nav").getByRole("button", { name: /Carrito/ }).click();
  await expect(dialog.locator(".cart-checkout")).toContainText("490.000");
});

test("El catálogo carga las fotos publicadas y permite buscar por código", async ({ page, request }) => {
  const { products } = await readPublicCatalog(request);
  const photoCount = products.filter(product => product.image !== null).length;
  const sample = products.find(product => product.sku === "camilo-02") ?? products[0];
  if (!sample) throw new Error("La demo debe tener productos publicados para probar la búsqueda.");

  await page.goto(web + "/catalogo");
  const cards = page.locator(".piece");
  const images = cards.locator("img");
  await expect(cards).toHaveCount(products.length);
  await expect(images).toHaveCount(photoCount);
  await images.evaluateAll(nodes => Promise.all(nodes.map(node => {
    const img = node as HTMLImageElement;
    img.loading = "eager";
    return img.decode();
  })));
  const search = page.getByRole("searchbox");
  await search.fill(sample.sku + " sin coincidencias para esta prueba");
  await expect(page.getByRole("heading", { name: "No encontramos productos" })).toBeVisible();
  await expect(cards).toHaveCount(0);
  await search.clear();
  await search.pressSequentially(sample.sku);
  await expect(page).toHaveURL(url => url.searchParams.get("q") === sample.sku);
  await expect(cards.locator(`a[href="/productos/${sample.sku}"]`).getByRole("heading")).toHaveText(sample.name);
  await page.getByText("Limpiar filtros").click();
  await expect(search).toHaveValue("");
  await expect(cards).toHaveCount(products.length);
  await expect(images).toHaveCount(photoCount);
});

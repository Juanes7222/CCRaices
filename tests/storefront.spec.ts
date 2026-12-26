import { test, expect } from "@playwright/test";

const web = "http://127.0.0.1:3000";

test("Una tienda y sus productos tienen URL propia y conservan los filtros al volver", async ({ page }) => {
  await page.goto(web);
  await page.locator(".facade").filter({ hasText: "Rubén y Cueros" }).click();
  await expect(page).toHaveURL(web + "/tiendas/ruben");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".piece")).toHaveCount(12);
  await page.getByRole("button", { name: "Bolsos", exact: true }).click();
  await page.getByLabel("Ordenar por").selectOption("menor");
  await expect(page.locator(".piece")).toHaveCount(3);
  const filtered = page.url();
  await page.locator('a[href="/productos/ruben-01"]').click();
  await expect(page).toHaveURL(web + "/productos/ruben-01");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bolso de cuero");
  await page.getByRole("button", { name: "Favorito", exact: true }).click();
  await page.goBack();
  await expect(page).toHaveURL(filtered);
  await expect(page.locator(".piece")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Favorito, Bolso de cuero", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByLabel("Ordenar por")).toHaveValue("menor");
  await expect(page.getByRole("button", { name: "Bolsos", exact: true })).toHaveAttribute("aria-pressed", "true");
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

test("El catálogo incluye las 84 fotos y permite buscar por código", async ({ page }) => {
  await page.goto(web + "/catalogo");
  const images = page.locator(".piece img");
  await expect(images).toHaveCount(84);
  await images.evaluateAll(nodes => Promise.all(nodes.map(node => {
    const img = node as HTMLImageElement;
    img.loading = "eager";
    return img.decode();
  })));
  await page.getByRole("searchbox").pressSequentially("camilo-02");
  await expect(page.locator(".piece")).toHaveCount(1);
  await expect(page.locator(".piece h3")).toHaveText("Buso estampado");
  await page.getByText("Limpiar filtros").click();
  await expect(images).toHaveCount(84);
});

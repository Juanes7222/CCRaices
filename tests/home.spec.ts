import { test, expect } from "@playwright/test";

const web = "http://127.0.0.1:3000";

test("La entrada permite recorrer los talleres con teclado y abrir la tienda elegida", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(web);
  const entrance = page.locator("#inicio");
  await expect(entrance.getByRole("heading")).toContainText("Raíces");
  const shops = page.locator("#tiendas .track");
  await expect(shops.getByRole("link")).toHaveCount(7);
  expect(await shops.evaluate(row => row.scrollWidth - row.clientWidth)).toBeLessThan(2);
  const next = entrance.getByRole("button", { name: "Vista siguiente" });
  await next.press("Enter");
  await expect(next).toBeFocused();
  await expect(entrance.getByRole("heading")).toContainText("Bordados de Juan");
  await entrance.getByRole("button", { name: "Rubén y Cueros" }).press("Space");
  await entrance.getByRole("link", { name: "Visitar tienda" }).click();
  await expect(page).toHaveURL(web + "/tiendas/ruben");
});

test("La portada móvil respeta movimiento reducido y permite comprar desde destacados", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(web);
  await expect(page.locator("#catalogo .piece")).toHaveCount(7);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375);
  const entrance = page.locator("#inicio");
  await entrance.evaluate(target => {
    const touch = (clientX: number) => new Touch({ identifier: 1, target, clientX, clientY: 190 });
    target.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: [touch(295)] }));
    target.dispatchEvent(new TouchEvent("touchend", { bubbles: true, changedTouches: [touch(83)] }));
  });

  await expect(entrance.getByRole("heading")).toContainText("Bordados de Juan");
  expect(await entrance.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
  await entrance.getByRole("button", { name: "Vista anterior" }).click();
  await entrance.getByText("Explorar tiendas").click();
  await expect(page).toHaveURL(web + "/#tiendas");
  await page.getByRole("button", { name: "Vista rápida de Bolso de cuero" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Agregar al carrito" }).click();
  await expect(dialog.locator(".cart-item")).toContainText("Bolso de cuero");
  await expect(page).toHaveURL(web + "/#tiendas");
});

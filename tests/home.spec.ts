import { test, expect } from "@playwright/test";

const web = "http://127.0.0.1:3000";

test("El acercamiento de la portada sigue el scroll y se revierte sin mover el directorio", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(web);
  await page.evaluate(() => document.fonts.ready);
  const frame = page.locator(".passage-frame");
  const scale = () => frame.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a);
  const directory = () => page.locator("#tiendas").evaluate(el => el.getBoundingClientRect().top + scrollY);
  const before = await directory();
  await page.evaluate(() => window.scrollTo({ top: 180, behavior: "instant" }));
  if (await page.evaluate(() => CSS.supports("animation-range", "exit-crossing 0% exit-crossing 100%") && CSS.supports("animation-timeline", "view()"))) {
    await expect.poll(scale).toBeGreaterThan(1);
  }
  expect(await directory()).toBeCloseTo(before);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect.poll(scale).toBeCloseTo(1);
});

test("La entrada permite recorrer los talleres con teclado y abrir la tienda elegida", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(web);
  const entrance = page.locator("#inicio");
  await expect(entrance.getByRole("heading")).toContainText("Raíces");
  await expect(entrance.getByRole("link", { name: "Ver catálogo" })).toHaveAttribute("href", "/catalogo");
  const shops = page.locator("#tiendas .track");
  await expect(shops.getByRole("link")).toHaveCount(7);
  expect(await shops.evaluate(row => row.scrollWidth - row.clientWidth)).toBeLessThan(2);
  const next = entrance.getByRole("button", { name: "Vista siguiente" });
  await page.evaluate(() => document.fonts.ready);
  const controlsTop = await next.evaluate(button => button.getBoundingClientRect().top);
  await next.press("Enter");
  await expect(next).toBeFocused();
  await expect(entrance.getByRole("heading")).toContainText("Bordados de Juan");
  expect(await next.evaluate(button => button.getBoundingClientRect().top)).toBeCloseTo(controlsTop);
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

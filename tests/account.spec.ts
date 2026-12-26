import { test, expect } from "@playwright/test";

const account = "http://127.0.0.1:3000/mi-cuenta";

test("El recorrido muestra las siete tiendas y se detiene al escribir", async ({ page }) => {
  await page.clock.install();
  await page.goto(account);
  const showcase = page.getByRole("group", { name: "Tiendas de Raíces" });
  const shop = showcase.getByRole("link");
  await expect(showcase.getByRole("button", { name: "Pausar recorrido" })).toBeVisible();
  const seen = new Set<string | null>();
  for (let i = 0; i < 7; i++) {
    seen.add(await shop.getAttribute("href"));
    await page.clock.fastForward(6000);
  }
  expect(seen.size).toBe(7);
  await page.getByLabel("Correo electrónico").fill("cliente@example.com");
  const stopped = await shop.getAttribute("href");
  await expect(showcase.getByRole("button", { name: "Reproducir recorrido" })).toBeVisible();
  await page.clock.fastForward(6500);
  await expect(shop).toHaveAttribute("href", stopped!);
  await showcase.getByRole("button", { name: "Tienda siguiente" }).click();
  await expect(shop).not.toHaveAttribute("href", stopped!);
  await showcase.getByRole("button", { name: "Tienda anterior" }).click();
  await expect(shop).toHaveAttribute("href", stopped!);
  await shop.click();
  await expect(page).toHaveURL("http://127.0.0.1:3000" + stopped);
});

test("El registro móvil conserva el correo y reinicia la contraseña al cambiar de modo", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(account + "?siguiente=pedidos");
  await expect(page.getByRole("button", { name: "Reproducir recorrido" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continuar con Google" })).toBeVisible();
  const email = page.getByLabel("Correo electrónico");
  await email.fill("prueba@example.com");
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await expect(email).toHaveValue("prueba@example.com");
  await expect(page.getByLabel("Nombre", { exact: true })).toBeVisible();
  await expect(page.locator('input[name="next"]')).toHaveValue("pedidos");
  const password = page.getByLabel("Contraseña", { exact: true });
  await expect(password).toHaveAttribute("minlength", "12");
  await password.fill("prueba");
  await page.getByRole("button", { name: "Mostrar contraseña" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(password).toHaveValue("");
  await expect(password).toHaveAttribute("type", "password");
  await expect(email).toHaveValue("prueba@example.com");
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375);
});

import { expect, test } from "@playwright/test";
import { samplePdf } from "./fixtures/private-files";

const support = "http://127.0.0.1:3000/atencion-al-cliente";

test("La consulta conserva el borrador y la revisión de una PQRS de visitante", async ({ page }) => {
  await page.goto(support);
  const filing = page.getByRole("tab", { name: "Radicar una PQRS" });
  const lookup = page.getByRole("tab", { name: "Consultar estado" });
  const subject = page.getByLabel("Asunto");
  await page.getByLabel("Tipo de solicitud").selectOption("payment_issue");
  await expect(page.locator('select[name="orderId"]')).toHaveCount(0);
  await subject.fill("Pago de prueba");
  await filing.press("ArrowRight");
  await expect(lookup).toBeFocused();
  await expect(page).toHaveURL(support + "#consultar");
  await expect(page.getByLabel("Código privado")).toHaveAttribute("type", "password");
  await expect(subject).toBeHidden();
  await page.goBack();
  await expect(subject).toHaveValue("Pago de prueba");
  await page.getByLabel("Descripción").fill("No se registró el intento de prueba.");
  await page.getByLabel("Nombre", { exact: true }).fill("Cliente Demo");
  await page.getByLabel("Correo electrónico").fill("cliente@example.com");
  const attachment = page.getByRole("button", { name: "comprobante.pdf", exact: true });
  await page.getByLabel("Adjuntar archivos").setInputFiles({
    name: "comprobante.pdf", mimeType: "application/octet-stream", buffer: samplePdf(),
  });
  await attachment.click();
  const preview = page.getByRole("dialog", { name: "comprobante.pdf" });
  const frame = preview.locator("iframe");
  await expect(frame).toHaveAttribute("src", /^blob:/);
  const localUrl = await frame.getAttribute("src");
  expect(await page.evaluate(async url => (await fetch(url!)).headers.get("content-type"), localUrl)).toBe("application/pdf");
  await preview.getByRole("button", { name: "Cerrar vista previa" }).click();
  await expect(frame).toHaveCount(0);
  await expect.poll(() => page.evaluate(url => fetch(url!).then(() => false, () => true), localUrl)).toBe(true);
  await page.getByRole("button", { name: "Revisar solicitud" }).click();
  await expect(page.getByRole("heading", { name: "Revisa tu solicitud" })).toBeFocused();
  await attachment.click();
  await expect(frame).toHaveAttribute("src", /^blob:/);
  await preview.getByRole("button", { name: "Cerrar vista previa" }).click();
  await lookup.click();
  await filing.click();
  await expect(page.getByText("Pago de prueba", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Editar datos" }).click();
  await expect(subject).toHaveValue("Pago de prueba");
  await page.getByRole("button", { name: "Quitar comprobante.pdf" }).click();
  await expect(attachment).toHaveCount(0);
});

test("La consulta directa y las preguntas frecuentes funcionan en móvil", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(support + "#consultar");
  await expect(page.getByRole("tab", { name: "Consultar estado" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByLabel("Radicado", { exact: true })).toBeVisible();
  await page.getByText("¿Dónde encuentro mi código privado?").click();
  await expect(page.getByText(/Aparece una sola vez/)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

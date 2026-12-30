import { randomBytes } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
import type { PublicCatalog } from "../packages/shared/catalog";
import { samplePdf } from "./fixtures/private-files";
import { admin, api, openDemoDatabase, prepareReviewer, releaseDemoAccounts, web } from "./fixtures/supplier-journey";

const applicationUrl = web + "/proveedores/registro?modo=postulacion";
const documentsUrl = web + "/proveedores/registro/documentos";
const productRequestsUrl = web + "/proveedores/tienda/solicitudes";
const carrier = "Servientrega";
const originalImage = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGMwAwAAOAA3C6jKtwAAAABJRU5ErkJggg==", "base64");
const correctedImage = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGPYCQAAuwC66gZb5QAAAABJRU5ErkJggg==", "base64");

const button = (scope: Page | Locator, name: string) => scope.getByRole("button", { name, exact: true });
const heading = (scope: Page | Locator, name: string) => scope.getByRole("heading", { name, exact: true });
const select = (scope: Page | Locator, name: string) => scope.getByRole("combobox", { name, exact: true });
const field = (scope: Page | Locator, name: string) => scope.getByLabel(name, { exact: true });
const link = (scope: Page | Locator, name: string) => scope.getByRole("link", { name, exact: true });

async function register(page: Page, name: string, email: string) {
  await field(page, "Nombre").fill(name);
  await field(page, "Correo electrónico").fill(email);
  await field(page, "Contraseña").fill(randomBytes(18).toString("hex"));
  await button(page, "Crear mi cuenta").click();
}

async function uploadDocument(page: Page, kind: string, filename: string, replacement = false) {
  const document = page.getByRole("article", { name: kind, exact: true });
  const pdf = filename.endsWith(".pdf");
  if (!replacement) await document.getByText("Subir documento", { exact: true }).click();
  await field(document, replacement ? "Archivo corregido" : "Archivo").setInputFiles({
    name: filename, mimeType: pdf ? "application/pdf" : "image/png",
    buffer: pdf ? samplePdf() : replacement ? correctedImage : originalImage,
  });
  await button(document, filename).click();
  const preview = page.getByRole("dialog", { name: filename, exact: true });
  if (pdf) {
    await expect(preview.locator("iframe")).toHaveAttribute("src", /^blob:/);
  } else {
    await expect.poll(() => preview.getByRole("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);
  }
  await button(preview, "Cerrar vista previa").click();
  await button(document, replacement ? "Enviar reemplazo" : "Enviar archivo").click();
  await expect(document.getByText("En revisión", { exact: true })).toBeVisible();
  await expect(document.getByRole("button", { name: filename + ", versión " + (replacement ? 2 : 1) })).toBeVisible();
  await expect(document.getByText(replacement ? /^Versión 2[.]/ : /^Versión 1[.]/)).toBeVisible();
}

async function reviewDocument(page: Page, kind: string, correction?: string) {
  const document = page.getByRole("region", { name: "Documentos", exact: true })
    .getByRole("listitem").filter({ has: heading(page, kind) });
  const currentUrl = page.url();
  const tabs = page.context().pages().length;
  await document.getByRole("button", { name: /\bVer$/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator("iframe")).toHaveAttribute("src", /\?vista=previa$/);
  await expect(page).toHaveURL(currentUrl);
  expect(page.context().pages()).toHaveLength(tabs);
  if (correction) {
    await expect.poll(() => dialog.frameLocator("iframe").locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);
  }
  await dialog.getByRole("radio", { name: correction ? "Pedir corrección" : "Validar", exact: true }).check();
  if (correction) await dialog.getByLabel("Qué debe corregir el proveedor").fill(correction);
  await button(dialog, "Guardar revisión").click();
  await expect(dialog.getByRole("status")).toHaveText(correction ? "Requiere corrección" : "Validado");
  await button(dialog, "Cerrar vista previa").click();
  await expect(dialog).toBeHidden();
}

test.use({ reducedMotion: "reduce", actionTimeout: 12_000, navigationTimeout: 25_000 });
test.skip(process.env.CCRAICES_SUPPLIER_E2E !== "1", "Ejecuta pnpm test:supplier-journey con el entorno demo local.");

test("Una tienda nueva recibe su primer pedido y el cliente ve la guía", async ({ browser, page: buyer, request }) => {
  test.setTimeout(180_000);

  const id = randomBytes(5).toString("hex");
  const business = "Taller E2E " + id;
  const sku = "bolso-e2e-" + id;
  const unit = "E2" + id.toUpperCase();
  const product = "Bolso tejido de prueba " + id;
  const category = "Tejidos de prueba";
  const supplierEmail = "proveedor-" + id + "@example.test";
  const reviewerEmail = "equipo-" + id + "@example.test";
  const buyerEmail = "cliente-" + id + "@example.test";
  const guide = "GUIA-E2E-" + id;
  const trackingUrl = "https://www.servientrega.com/seguimiento?guia=" + guide;
  const correction = "Adjunta una copia legible del documento ficticio.";
  const db = openDemoDatabase();
  const [supplier, reviewer] = await Promise.all([
    browser.newPage({ reducedMotion: "reduce" }),
    browser.newPage({ reducedMotion: "reduce" }),
  ]);

  async function readCatalog() {
    const response = await request.get(api + "/catalog");
    await expect(response).toBeOK();
    return await response.json() as PublicCatalog;
  }

  try {
    const applicationId = await test.step("El proveedor registra su cuenta y radica la postulación", async () => {
      await expect(await request.get(api + "/health/ready")).toBeOK();
      await supplier.goto(applicationUrl);
      await register(supplier, "Proveedor de prueba", supplierEmail);
      await expect(heading(supplier, "Contacto")).toBeVisible();
      // The onboarding checks the Google link. Provision it for this synthetic account.
      await db.customer.update({ where: { email: supplierEmail }, data: { googleFirebaseUid: supplierEmail } });

      await field(supplier, "Nombre de contacto").fill("Proveedor de prueba");
      await field(supplier, "Teléfono").fill("3000000000");
      await select(supplier, "Tipo de persona").selectOption("natural");
      await button(supplier, "Guardar y continuar").click();

      await select(supplier, "Departamento").selectOption("76");
      await select(supplier, "Municipio").selectOption("76147");
      await field(supplier, "Dirección de operación").fill("Calle ficticia 1 # 2-03");
      await button(supplier, "Usar la dirección de operación").click();
      await button(supplier, "Guardar y continuar").click();

      await field(supplier, "Nombre del emprendimiento").fill(business);
      await field(supplier, "Descripción del oficio").fill("Elaboramos bolsos tejidos a mano para la demo.");
      await field(supplier, "Producto que propones").fill(product);
      await field(supplier, "Unidades que puedes preparar al mes").fill("10");
      await button(supplier, "Guardar y continuar").click();

      await expect(heading(supplier, "Revisa tu postulación")).toBeVisible();
      await field(supplier, "Confirmo que los datos de la postulación son correctos.").check();
      await button(supplier, "Radicar postulación").click();
      await expect(heading(supplier, "Postulación en revisión")).toBeVisible();
      const filing = supplier.getByText("Radicado", { exact: true }).locator("xpath=following-sibling::dd[1]");
      await expect(filing).toHaveText(/^[\da-f-]{36}$/);
      return await filing.innerText();
    });
    const dossierUrl = admin + "/postulaciones/" + applicationId;

    await test.step("El equipo aprueba la postulación y valida los documentos corregidos", async () => {
      await prepareReviewer(db, reviewer.context(), reviewerEmail);
      await reviewer.goto(dossierUrl);
      await expect(heading(reviewer, business)).toBeVisible();
      await reviewer.getByRole("radio", { name: "Aprobar", exact: true }).check();
      await reviewer.getByLabel("Motivo de la decisión").fill("Postulación ficticia aprobada para la prueba.");
      await button(reviewer, "Guardar decisión").click();
      await expect(heading(reviewer, "Decisión registrada")).toBeVisible();
      await expect(button(reviewer, "Crear tienda en borrador")).toHaveCount(0);

      await supplier.reload();
      await link(supplier, "Ir a mis documentos").click();
      await uploadDocument(supplier, "Documento de identidad", "identidad.png");
      await uploadDocument(supplier, "RUT", "rut.pdf");

      const supplierTabs = supplier.context().pages().length;
      await button(supplier, "identidad.png, versión 1").click();
      const imagePreview = supplier.getByRole("dialog", { name: "identidad.png" });
      await expect(imagePreview).toBeVisible();
      await expect.poll(() => imagePreview.frameLocator("iframe").locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);
      await expect(supplier).toHaveURL(documentsUrl);
      expect(supplier.context().pages()).toHaveLength(supplierTabs);
      await supplier.keyboard.press("Escape");
      await expect(imagePreview).toBeHidden();

      await button(supplier, "rut.pdf, versión 1").click();
      const supplierPdfDialog = supplier.getByRole("dialog", { name: "rut.pdf" });
      const supplierPdfUrl = web + await supplierPdfDialog.locator("iframe").getAttribute("src");
      const supplierPdf = await supplier.context().request.get(supplierPdfUrl);
      await expect(supplierPdf).toBeOK();
      expect(supplierPdf.headers()).toMatchObject({
        "content-type": "application/pdf", "content-disposition": "inline; filename*=UTF-8''rut.pdf",
        "cache-control": "private, no-store", "x-frame-options": "SAMEORIGIN",
      });
      expect(supplierPdf.headers()["content-security-policy"]).toContain("frame-ancestors 'self'");
      expect((await request.get(supplierPdfUrl)).status()).toBe(401);
      expect(await supplierPdf.body()).toEqual(samplePdf());
      await button(supplierPdfDialog, "Cerrar vista previa").click();

      await reviewer.reload();
      await reviewer.getByRole("button", { name: /rut\.pdf/ }).click();
      const pdfDialog = reviewer.getByRole("dialog", { name: "rut.pdf" });
      const reviewerPdfHref = await pdfDialog.locator("iframe").getAttribute("src");
      const reviewerPdf = await reviewer.context().request.get(admin + reviewerPdfHref);
      await expect(reviewerPdf).toBeOK();
      expect(reviewerPdf.headers()).toMatchObject({
        "content-type": "application/pdf", "content-disposition": "inline; filename*=UTF-8''rut.pdf",
        "x-content-type-options": "nosniff",
        "x-frame-options": "SAMEORIGIN",
      });
      expect(reviewerPdf.headers()["content-security-policy"]).toContain("frame-ancestors 'self'");
      expect((await request.get(admin + reviewerPdfHref)).status()).toBe(401);
      await button(pdfDialog, "Cerrar vista previa").click();
      const downloadHref = await reviewer.getByRole("link", { name: "Descargar rut.pdf, versión 1" }).getAttribute("href");
      const attachment = await reviewer.context().request.get(admin + downloadHref);
      expect(attachment.headers()["content-disposition"]).toBe("attachment; filename*=UTF-8''rut.pdf");
      await reviewDocument(reviewer, "Documento de identidad", correction);
      await reviewDocument(reviewer, "RUT");
      await expect(button(reviewer, "Crear tienda en borrador")).toHaveCount(0);

      await supplier.goto(documentsUrl);
      await expect(supplier.getByText(correction, { exact: false })).toBeVisible();
      await uploadDocument(supplier, "Documento de identidad", "identidad-corregida.png", true);
      await supplier.getByText("Versiones anteriores (1)", { exact: true }).click();
      await button(supplier, "identidad.png, versión 1").click();
      const historyPreview = supplier.getByRole("dialog", { name: "identidad.png" });
      await expect(historyPreview.getByText("Versión 1", { exact: true })).toBeVisible();
      await button(historyPreview, "Cerrar vista previa").click();
      await reviewer.reload();
      await reviewDocument(reviewer, "Documento de identidad");
      await expect(reviewer.getByText("2 de 2 documentos básicos validados")).toBeVisible();
      await expect(reviewer.getByText("Versiones anteriores (1)")).toBeVisible();
    });

    const draftUrl = await test.step("El equipo da de alta la tienda y el proveedor prepara el catálogo privado", async () => {
      await reviewer.getByLabel("Código del local").fill(unit);
      await button(reviewer, "Crear tienda en borrador").click();
      await expect(reviewer.getByText("Tienda creada en borrador", { exact: true })).toBeVisible();
      const activation = reviewer.getByRole("region", { name: "Activación de tienda", exact: true });
      await expect(activation).toContainText("El titular debe completar la categoría antes de publicar.");

      await supplier.goto(web + "/proveedores/configuracion");
      await expect(heading(supplier, "Configuración del negocio")).toBeVisible();
      await expect(supplier.getByRole("radio", { name: "Inicial" })).toBeChecked();
      const stamp = supplier.getByRole("radio", { name: "Flor" });
      await stamp.check();
      await field(supplier, "Principal").fill("#623724");
      await field(supplier, "Fondo").fill("#321801");
      await field(supplier, "Sello").fill("#efdbbe");
      await supplier.locator('input[aria-label="Foto de portada"]').setInputFiles({
        name: "portada.png", mimeType: "image/png", buffer: originalImage,
      });
      await field(supplier, "Horizontal").fill("25");
      await field(supplier, "Vertical").fill("75");
      await field(supplier, "Actividad del negocio").fill(category);
      await field(supplier, "Descripción breve").fill("Tienda de prueba para el recorrido de la primera venta.");
      await button(supplier, "Guardar cambios").click();
      await expect(supplier).toHaveURL(/guardado=1/);
      await supplier.reload();
      await expect(field(supplier, "Actividad del negocio")).toHaveValue(category);
      await expect(stamp).toBeChecked();
      await expect(field(supplier, "Fondo")).toHaveValue("#321801");
      await field(supplier, "Logo propio").setInputFiles({
        name: "logo.png", mimeType: "image/png", buffer: correctedImage,
      });
      await expect(supplier.getByRole("radio", { name: "Mi logo" })).toBeChecked();
      await button(supplier, "Guardar cambios").click();
      const logo = supplier.locator(".store-window .workshop-stamp img");
      await expect(logo).toHaveAttribute("src", /^\/media\/perfil\//);
      await expect.poll(() => logo.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
      const privatePath = (await logo.getAttribute("src"))!;
      expect((await request.get(web + privatePath)).status()).toBe(404);
      expect((await request.get(web + privatePath.replace("/perfil/", "/tiendas/"))).status()).toBe(404);

      await supplier.goto(productRequestsUrl + "/nueva?tipo=SOL-01");
      await field(supplier, "Nombre del producto").fill(product);
      await button(supplier, "Crear categoría").click();
      const categoryDialog = supplier.getByRole("dialog", { name: "Nueva categoría" });
      await field(categoryDialog, "Nombre de la categoría").fill(category);
      await button(categoryDialog, "Crear y seleccionar").click();
      await expect(categoryDialog).toBeHidden();
      await expect(select(supplier, "Categoría")).toHaveValue(category);
      await field(supplier, "Código SKU").fill(sku);
      await field(supplier, "Descripción").fill("Bolso tejido ficticio para el primer pedido de la tienda.");
      await button(supplier, "Guardar y continuar").click();

      await field(supplier, "Precio de venta en COP").fill("75000");
      await field(supplier, "Inventario en unid.").fill("2");
      await button(supplier, "1 día hábil").click();
      await button(supplier, "Guardar y continuar").click();

      await field(supplier, "Peso del producto en kg").fill("0.5");
      await field(supplier, "Peso con empaque en kg").fill("0.7");
      await field(supplier, "Largo en cm").fill("30");
      await field(supplier, "Ancho en cm").fill("20");
      await field(supplier, "Alto en cm").fill("10");
      await button(supplier, "Revisar producto").click();
      await expect(heading(supplier, "Revisa el producto")).toBeVisible();
      await expect(supplier.getByText("Producto guardado en borrador.", { exact: false })).toBeVisible();
      await expect(button(supplier, "Publicar producto")).toHaveCount(0);
      const catalog = await readCatalog();
      expect(catalog.stores.find(store => store.unit === unit)).toBeUndefined();
      expect(catalog.products.find(entry => entry.sku === sku)).toBeUndefined();
      return supplier.url();
    });

    await test.step("Raíces revisa el contrato, el titular acepta y Raíces registra la formalización", async () => {
      const contractPath = "/supplier/registration/" + applicationId + "/contract";
      const activationPath = api + "/internal/applications/" + applicationId + "/activacion";
      const contractUrl = web + "/proveedores/registro/contrato";
      const reference = "Formalización ficticia " + id;
      const reviewerToken = (await reviewer.context().cookies(admin)).find(cookie => cookie.name === "raices_internal")!.value;
      const supplierToken = (await supplier.context().cookies(web)).find(cookie => cookie.name === "raices_customer_session")!.value;
      const reviewerHeaders = { authorization: "Bearer " + reviewerToken };
      const supplierHeaders = { authorization: "Bearer " + supplierToken };
      const profile = await request.get(api + "/internal/applications/" + applicationId, { headers: reviewerHeaders });
      await expect(profile).toBeOK();
      const { onboarding: { store: { profileRevision } } } = await profile.json();
      const expectActivationBlocked = async (contractVersion: number) => {
        const result = await request.post(activationPath, {
          headers: reviewerHeaders, data: { profileRevision, contractVersion, confirmed: true },
        });
        expect(result.status()).toBe(409);
        expect((await result.json()).message).toContain("Registra la formalización");
      };

      await buyer.goto(web + "/mi-cuenta");
      await button(buyer, "Crear cuenta").click();
      await register(buyer, "Cliente de prueba", buyerEmail);
      await expect(heading(buyer, "Mi cuenta")).toBeVisible();
      const buyerToken = (await buyer.context().cookies(web)).find(cookie => cookie.name === "raices_customer_session")!.value;
      const buyerHeaders = { authorization: "Bearer " + buyerToken };

      await reviewer.goto(dossierUrl);
      const contract = reviewer.getByRole("region", { name: "Contrato del proveedor", exact: true });
      const activation = reviewer.getByRole("region", { name: "Activación de tienda", exact: true });
      await expect(activation).toContainText("Registra la formalización del contrato antes de activar la tienda.");
      await expectActivationBlocked(1);

      await contract.getByText("Preparar borrador", { exact: true }).click();
      await button(contract, "Guardar borrador").click();
      await expect(contract.getByRole("status")).toHaveText("Borrador");
      await supplier.goto(applicationUrl);
      await link(supplier, "Consultar mi contrato").click();
      await expect(supplier.getByText("El borrador estará disponible cuando Raíces complete la revisión.")).toBeVisible();
      expect((await request.post(api + contractPath + "/accept", {
        headers: supplierHeaders, data: { version: 1, confirmed: true },
      })).status()).toBe(409);

      await contract.getByText("Revisar el contrato", { exact: true }).click();
      await select(contract, "Resultado de la revisión").selectOption("returned");
      await field(contract, "Observación de la revisión").fill("Actualizar la dirección de notificaciones.");
      await button(contract, "Guardar revisión").click();
      await expect(contract.getByRole("status")).toHaveText("Devuelto para corrección");

      await contract.getByText("Preparar nueva versión", { exact: true }).click();
      await field(contract, "Dirección de notificaciones").fill("Calle corregida 2 # 3-04");
      await button(contract, "Guardar borrador").click();
      await expect(contract.getByText("Leer borrador · versión 2", { exact: true })).toBeVisible();
      await expect(contract.getByText("Versiones anteriores (1)")).toBeVisible();
      await contract.getByText("Revisar el contrato", { exact: true }).click();
      await select(contract, "Resultado de la revisión").selectOption("reviewed");
      await field(contract, "Observación de la revisión").fill("Borrador listo para aceptación de prueba.");
      await button(contract, "Guardar revisión").click();
      await expect(contract.getByRole("status")).toHaveText("Pendiente de aceptación");
      const premature = await request.post(api + "/internal/applications/" + applicationId + "/contract", {
        headers: reviewerHeaders, data: { action: "formalized", version: 2, note: reference, confirmed: true },
      });
      expect(premature.status()).toBe(409);
      expect((await premature.json()).message).toContain("El proveedor debe aceptar");

      await supplier.goto(contractUrl);
      await supplier.getByText("Leer borrador · versión 2", { exact: true }).click();
      const document = supplier.getByRole("region", { name: "Texto del contrato, versión 2" });
      await expect(document).toContainText("Calle corregida 2 # 3-04");
      await expect(document).toContainText("CLÁUSULA VIGÉSIMA OCTAVA.");
      await expect(document).toContainText("NIT X");
      expect((await request.get(api + contractPath, { headers: buyerHeaders })).status()).toBe(404);
      expect((await request.post(api + contractPath + "/accept", {
        headers: supplierHeaders, data: { version: 1, confirmed: true },
      })).status()).toBe(409);
      const consent = supplier.getByRole("checkbox", { name: /He leído esta versión del borrador/ });
      await expect(consent).not.toBeChecked();
      await consent.check();
      await button(supplier, "Aceptar borrador de prueba").click();
      await expect(supplier.getByText("Aceptación registrada", { exact: true })).toBeVisible();
      await expect(await request.post(api + contractPath + "/accept", {
        headers: supplierHeaders, data: { version: 2, confirmed: true },
      })).toBeOK();
      await expectActivationBlocked(2);

      await reviewer.reload();
      await expect(contract.getByRole("status")).toHaveText("Aceptación registrada");
      await contract.getByText("Registrar formalización", { exact: true }).click();
      await field(contract, "Referencia interna de formalización").fill(reference);
      await field(contract, "Confirmo el registro de formalización para esta demostración.").check();
      await button(contract, "Registrar formalización de prueba").click();
      await expect(contract.getByRole("status")).toHaveText("Formalización de prueba registrada");
      await expect(contract.getByText(reference, { exact: true })).toBeVisible();
      expect((await readCatalog()).stores.find(store => store.unit === unit)).toBeUndefined();
      await supplier.reload();
      await expect(supplier.getByText("Formalización de prueba registrada", { exact: true })).toBeVisible();
      await expect(supplier.getByText(reference, { exact: true })).toHaveCount(0);
    });

    const storePath = await test.step("El equipo activa la tienda y el proveedor publica el primer producto", async () => {
      await reviewer.goto(dossierUrl);
      const activation = reviewer.getByRole("region", { name: "Activación de tienda", exact: true });
      await expect(activation).toContainText(category);
      await activation.getByText("Revisar y activar tienda", { exact: true }).click();
      await field(activation, "Revisé la ficha y confirmo la activación de la tienda.").check();
      await button(activation, "Activar tienda").click();
      await expect(activation.getByRole("status")).toHaveText("Tienda activada");
      await expect(activation).toContainText("Versión del contrato");
      const record = await db.supplierOnboarding.findUnique({ where: { applicationId }, select: { contractVersion: true } });
      expect(record?.contractVersion).toBe(2);
      const catalog = await readCatalog();
      const publicStore = catalog.stores.find(store => store.unit === unit);
      expect(publicStore?.name).toBe(business);
      expect(publicStore).toMatchObject({
        stamp: "logo", themeColor: "#623724", coverColor: "#321801", stampColor: "#efdbbe", focusX: 25, focusY: 75,
      });
      expect(catalog.products.find(entry => entry.sku === sku)).toBeUndefined();

      await buyer.goto(web + "/tiendas");
      await buyer.getByRole("link").filter({ has: heading(buyer, business) }).click();
      await expect(buyer).toHaveURL(web + "/tiendas/" + publicStore?.id);
      const publicLogo = buyer.locator(".store-window .workshop-stamp img");
      await expect(publicLogo).toHaveAttribute("src", "/" + publicStore?.logo);
      await expect.poll(() => publicLogo.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
      await expect(buyer.getByRole("heading", { name: business, level: 1, exact: true })).toBeVisible();
      await expect(buyer.getByRole("link", { name: product })).toHaveCount(0);
      const path = new URL(buyer.url()).pathname;

      await supplier.goto(draftUrl);
      await button(supplier, "Publicar producto").click();
      await expect(supplier).toHaveURL(/\/proveedores\/tienda\/producto\?/);
      expect((await readCatalog()).products.find(entry => entry.sku === sku)).toMatchObject({
        name: product, storeId: publicStore?.id, price: 75000, stock: 2,
      });
      return path;
    });

    const orderPath = await test.step("El cliente cotiza, confirma el pedido y aprueba el pago simulado", async () => {
      await buyer.goto(web + storePath);
      await buyer.getByRole("link", { name: product }).click();
      await expect(heading(buyer, product)).toBeVisible();
      await button(buyer, "Agregar al carrito").click();
      const cart = buyer.getByRole("dialog");
      await cart.getByText("Comprar esta tienda", { exact: true }).click();
      await select(cart, "Departamento").selectOption("05");
      await select(cart, "Municipio").selectOption("05001");
      await field(cart, "Dirección de entrega").fill("Calle ficticia 10 # 12-34");
      await cart.getByText("Transportadora", { exact: true }).filter({ visible: true }).click();
      await select(cart, "Transportadora").selectOption(carrier);
      await button(cart, "Revisar total").click();
      await expect(heading(cart, "Revisa tu pedido")).toBeVisible();
      await field(cart, "Confirmo los datos y acepto las condiciones del pedido de prueba.").check();
      await button(cart, "Confirmar pedido de prueba").click();

      const order = link(cart, "Ver pedido y pago");
      await expect(order).toHaveAttribute("href", /^\/mis-pedidos\/[\da-f-]{36}$/);
      const path = (await order.getAttribute("href"))!;
      await expect(cart.locator('[aria-current="step"]')).toContainText("Confirmación");
      const receipt = cart.getByRole("region", { name: "Comprobante del pedido" });
      await expect(receipt).toContainText(path.split("/").at(-1)!);
      await expect(receipt).toContainText("Pago simulado pendiente");
      await order.click();
      await expect(heading(buyer, "Pago simulado")).toBeVisible();
      await select(buyer, "Resultado a simular").selectOption("approved");
      await button(buyer, "Simular pago").click();
      await expect(buyer.getByText(/El pago de prueba quedó aprobado/)).toBeVisible();
      await expect(link(buyer, "Rastrear envío")).toHaveCount(0);
      return path;
    });

    await test.step("El proveedor prepara y despacha ese mismo pedido", async () => {
      await supplier.goto(web + "/proveedores/pedidos");
      const orderId = orderPath.split("/").at(-1)!;
      await supplier.locator('a[href="/proveedores/pedidos/' + orderId + '"]').click();
      await expect(heading(supplier, "Pedido #" + orderId.slice(0, 8).toUpperCase())).toBeVisible();
      await expect(supplier.getByText(product, { exact: true })).toBeVisible();
      await button(supplier, "Iniciar preparación").click();
      await button(supplier, "Marcar listo para despacho").click();
      await field(supplier, "Número de guía").fill(guide);
      await field(supplier, "Enlace oficial de seguimiento").fill(trackingUrl);
      await button(supplier, "Registrar despacho").click();
      await expect(heading(supplier, "Despacho completado")).toBeVisible();
    });

    await test.step("El cliente encuentra la guía del pedido en Mis pedidos", async () => {
      await buyer.goto(web + "/mis-pedidos");
      await buyer.locator('a[href="' + orderPath + '"]').click();
      const tracking = buyer.getByRole("region", { name: "Seguimiento", exact: true });
      await expect(tracking).toContainText("Despachado");
      await expect(tracking).toContainText(carrier);
      await expect(tracking.getByText(guide, { exact: true })).toBeVisible();
      await expect(link(tracking, "Rastrear envío")).toHaveAttribute("href", trackingUrl);
    });

    await test.step("El proveedor retira el logo y la foto sin perder la portada en móvil", async () => {
      await supplier.goto(web + "/proveedores/configuracion");
      const previous = (await readCatalog()).stores.find(store => store.unit === unit)!;
      await button(supplier, "Quitar logo").click();
      await button(supplier, "Quitar foto").click();
      await supplier.getByRole("radio", { name: "Sin sello" }).check();
      await button(supplier, "Guardar cambios").click();
      await expect(supplier.getByText("Cambios publicados", { exact: true })).toBeVisible();
      expect((await readCatalog()).stores.find(store => store.unit === unit)).toMatchObject({
        stamp: "none", logo: null, image: null, coverColor: "#321801",
      });
      expect((await request.get(web + "/" + previous.logo)).status()).toBe(404);
      await buyer.setViewportSize({ width: 320, height: 740 });
      await buyer.goto(web + "/tiendas/" + previous.id);
      const cover = buyer.locator(".store-cover");
      await expect(cover.locator(".store-window")).toHaveCount(0);
      await expect(cover.getByRole("heading")).toHaveText(business);
      const nav = await cover.getByRole("navigation").boundingBox();
      const caption = await cover.locator(".store-caption").boundingBox();
      expect(nav!.y).toBeGreaterThanOrEqual(caption!.y + caption!.height);
    });
  } finally {
    try {
      await releaseDemoAccounts(db, supplierEmail, reviewerEmail, buyerEmail);
    } finally {
      await Promise.all([db.$disconnect(), supplier.close(), reviewer.close()]);
    }
  }
});

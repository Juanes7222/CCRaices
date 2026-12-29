import { createHash } from "node:crypto";
import type { createPrismaClient } from "@ccraices/database/client";
import type { CustomerProfile } from "@ccraices/shared/customers";
import type { SupplierContractAction, SupplierContractFile, SupplierContractVersion } from "@ccraices/shared/suppliers";
import departments from "@ccraices/shared/colombia.json";
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { databaseTime } from "../orders/order-state";
import { dossierSchema } from "./dossier";
import { mandatoryDocumentsValidated } from "./onboard-supplier";
import { lockSupplierAccount } from "./supplier-access";
import { requireInternalChange } from "../internal/staff-access";
import template from "./supplier-contract-template.json";
import { documentVersions } from "./supplier-documents";

type DB = ReturnType<typeof createPrismaClient>;
type ContractReader = Pick<DB, "supplierContractVersion">;

const acceptance = "He leído esta versión del borrador y confirmo mi conformidad para continuar la vinculación de demostración. La firma definitiva queda pendiente de aprobación.";
const date = new Intl.DateTimeFormat("es-CO", { dateStyle: "long", timeZone: "America/Bogota" });
const plainText = (max: number, min = 1) => z.string().trim().min(min).max(max).regex(/^[^\p{Cc}]+$/u);
const reviewNote = z.string().trim().min(3).max(500).refine(value => !/\p{Cc}/u.test(value.replace(/[\r\n\t]/g, "")));
const versionNumber = z.int().positive();
const internalAction = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("draft"), version: z.int().nonnegative(), supplierName: plainText(100, 2), notificationAddress: plainText(160, 5) }),
  z.strictObject({ action: z.enum(["reviewed", "returned"]), version: versionNumber, note: reviewNote }),
  z.strictObject({ action: z.literal("formalized"), version: versionNumber, note: plainText(160, 3), confirmed: z.literal(true) }),
]);
const acceptanceInput = z.strictObject({ version: versionNumber, confirmed: z.literal(true) });
const stages = ["formalized", "accepted", "returned", "reviewed"] as const;

const contractFields = {
  version: true, templateVersion: true, supplierName: true, notificationAddress: true,
  paragraphs: true, digest: true, createdAt: true, author: { select: { name: true } },
  events: { select: { action: true, createdAt: true, note: true, actor: { select: { name: true } } } },
} as const;

function state(events: { action: SupplierContractAction }[]): SupplierContractVersion["state"] {
  return stages.find(action => events.some(event => event.action === action)) ?? "draft";
}

export async function readContractVersions(db: ContractReader, applicationId: string, internal: boolean): Promise<SupplierContractVersion[]> {
  const versions = await db.supplierContractVersion.findMany({
    where: { applicationId, ...(!internal && { events: { some: { action: "reviewed" } } }) },
    orderBy: { version: "desc" }, select: contractFields,
  });
  return versions.map(({ author, events, createdAt, ...version }) => ({
    ...version, state: state(events), createdAt: createdAt.toISOString(), author: internal ? author.name : null,
    events: events.sort((a, b) => stages.indexOf(b.action) - stages.indexOf(a.action)).map(event => ({
      action: event.action, date: event.createdAt.toISOString(), actor: internal ? event.actor.name : null,
      note: internal || event.action === "accepted" ? event.note : null,
    })),
  }));
}

async function latestContract(db: ContractReader, applicationId: string) {
  return db.supplierContractVersion.findFirst({
    where: { applicationId }, orderBy: { version: "desc" },
    select: { version: true, supplierName: true, notificationAddress: true, createdBy: true,
      events: { select: { action: true, note: true, actorId: true } } },
  });
}

export async function isContractFormalized(db: ContractReader, applicationId: string, version: number) {
  const contract = await latestContract(db, applicationId);
  return contract?.version === version && state(contract.events) === "formalized";
}

function checkedId(id: string) {
  if (!z.uuid().safeParse(id).success) throw new NotFoundException("Expediente no encontrado.");
  return id;
}

const eligibleApplication = { storeId: null, status: "approved", businessName: { not: null } } as const;

export async function readOwnContract(db: DB, customerId: string, id: string): Promise<SupplierContractFile> {
  const application = await db.supplierApplication.findUnique({
    where: { ...eligibleApplication, id: checkedId(id), customerId }, select: { id: true },
  });
  if (!application) throw new NotFoundException("Expediente no encontrado.");
  return { versions: await readContractVersions(db, id, false), acceptance };
}

export async function acceptOwnContract(db: DB, customerId: string, id: string, body: unknown) {
  const input = acceptanceInput.safeParse(body);
  if (!input.success) throw new BadRequestException("Confirma la aceptación de esta versión del borrador.");
  const { version } = input.data;
  await db.$transaction(async tx => {
    const application = await tx.supplierApplication.findUnique({
      where: { ...eligibleApplication, id: checkedId(id), customerId }, select: { id: true },
    });
    if (!application) throw new NotFoundException("Expediente no encontrado.");
    await lockSupplierAccount(tx, customerId);
    const contract = await latestContract(tx, id);
    if (contract?.version !== version) throw new ConflictException("La versión del contrato cambió. Vuelve a abrir el expediente.");
    if (contract.events.some(event => event.action === "accepted" && event.actorId === customerId)) return;
    if (state(contract.events) !== "reviewed") throw new ConflictException("La versión aún no está disponible para aceptar.");
    await tx.supplierContractEvent.create({
      data: { applicationId: id, version, action: "accepted", actorId: customerId, note: acceptance, createdAt: await databaseTime(tx) },
    });
  });
  return { saved: true };
}

export async function updateSupplierContract(db: DB, actor: CustomerProfile, id: string, body: unknown) {
  const input = internalAction.safeParse(body);
  if (!input.success) throw new BadRequestException("Revisa la versión y los datos del contrato.");
  const command = input.data;
  await db.$transaction(async tx => {
    await requireInternalChange(tx, actor, command.action === "draft" ? "contracts.draft"
      : command.action === "formalized" ? "contracts.formalize" : "contracts.review");
    const application = await tx.supplierApplication.findUnique({
      where: { ...eligibleApplication, id: checkedId(id) },
      select: { customerId: true, businessName: true, dossier: true, customer: { select: { email: true } } },
    });
    if (!application?.businessName) throw new NotFoundException("Expediente no encontrado.");
    if (application.customerId === actor.id) throw new ForbiddenException("Otra persona de Raíces debe gestionar tu contrato.");
    await lockSupplierAccount(tx, application.customerId);
    const contract = await latestContract(tx, id);
    const current = state(contract?.events ?? []);
    if (command.action === "draft") {
      if (contract?.version === command.version + 1 && current === "draft"
        && contract.createdBy === actor.id && contract.supplierName === command.supplierName
        && contract.notificationAddress === command.notificationAddress) return;
    } else if (contract?.version === command.version && contract.events.some(event =>
      event.action === command.action && event.actorId === actor.id && event.note === command.note)) return;

    if ((contract?.version ?? 0) !== command.version) throw new ConflictException("El contrato cambió. Actualiza el expediente.");
    const activated = await tx.supplierOnboarding.findUnique({ where: { applicationId: id }, select: { activatedAt: true } });
    if (activated?.activatedAt) throw new ConflictException("La tienda ya se activó. Su expediente contractual conserva la versión registrada.");
    if (!mandatoryDocumentsValidated(await documentVersions(tx, id))) {
      throw new ConflictException("Valida los documentos obligatorios antes de gestionar el contrato.");
    }

    if (command.action === "draft") {
      if (current !== "draft" && current !== "returned") throw new ConflictException("La versión revisada ya está cerrada a cambios.");
      const version = command.version + 1;
      const dossier = dossierSchema.safeParse(application.dossier).data;
      const department = departments.find(item => item.code === dossier?.location.departmentCode);
      const municipality = department?.municipalities.find(item => item.code === dossier?.location.municipalityCode);
      const now = await databaseTime(tx);
      const fields: Partial<Record<string, string>> = {
        numero_contrato: id, fecha_contrato: date.format(now), version_contrato: String(version),
        nombre_proveedor: command.supplierName, nombre_tienda: application.businessName,
        direccion_notificaciones: command.notificationAddress, correo_electronico: application.customer.email,
        telefono: dossier?.contact.phone, municipio: municipality?.name, departamento: department?.name,
      };
      const paragraphs = template.paragraphs.map(paragraph => paragraph.replaceAll(/\{\{([a-z_]+)\}\}/g, (_, key: string) => fields[key] ?? "X"));
      const digest = createHash("sha256").update(paragraphs.join("\n\n")).digest("hex");
      await tx.supplierContractVersion.create({ data: {
        applicationId: id, version, templateVersion: template.version, createdAt: now,
        supplierName: command.supplierName, notificationAddress: command.notificationAddress, paragraphs, digest, createdBy: actor.id,
      } });
      return;
    }

    const required = command.action === "formalized" ? "accepted" : "draft";
    if (!contract || current !== required) throw new ConflictException(command.action === "formalized"
      ? "El proveedor debe aceptar esta versión antes de registrar la formalización."
      : "Solo se puede revisar el borrador vigente.");
    await tx.supplierContractEvent.create({ data: {
      applicationId: id, version: command.version, action: command.action, note: command.note, actorId: actor.id,
      createdAt: await databaseTime(tx),
    } });
  });
  return { saved: true };
}

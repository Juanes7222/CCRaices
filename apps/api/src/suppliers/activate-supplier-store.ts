import type { createPrismaClient } from "@ccraices/database/client";
import type { CustomerProfile } from "@ccraices/shared/customers";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { databaseTime } from "../orders/order-state";
import { mandatoryDocumentsValidated, onboardedStoreFields, serializeOnboarding } from "./onboard-supplier";
import { lockSupplierAccount } from "./supplier-access";
import { requireInternalChange } from "../internal/staff-access";
import { isContractFormalized } from "./supplier-contracts";
import { documentVersions } from "./supplier-documents";

type DB = ReturnType<typeof createPrismaClient>;
const confirmation = z.strictObject({
  confirmed: z.literal(true),
  profileRevision: z.int().positive(),
  contractVersion: z.int().positive(),
});

export async function activateSupplierStore(db: DB, actor: CustomerProfile, id: string, body: unknown) {
  if (!z.uuid().safeParse(id).success) throw new NotFoundException("Postulación no encontrada.");
  return db.$transaction(async tx => {
    await requireInternalChange(tx, actor, "applications.activate");
    const application = await tx.supplierApplication.findUnique({
      where: { id, storeId: null, businessName: { not: null } },
      select: { customerId: true, status: true },
    });
    if (!application) throw new NotFoundException("Postulación no encontrada.");
    if (application.customerId === actor.id) throw new ConflictException("Otra persona de Raíces debe activar tu tienda.");
    await lockSupplierAccount(tx, application.customerId);

    const record = await tx.supplierOnboarding.findUnique({
      where: { applicationId: id }, select: onboardedStoreFields,
    });
    if (!record) throw new ConflictException("Crea la tienda en borrador antes de activarla.");
    if (record.activatedAt && record.store.isPublished) return serializeOnboarding(record);
    if (record.activatedAt || record.store.isPublished) throw new ConflictException("El estado de publicación ya cambió.");
    const input = confirmation.safeParse(body);
    if (!input.success) throw new BadRequestException("Revisa la ficha y la versión contractual antes de activar la tienda.");
    if (!await isContractFormalized(tx, id, input.data.contractVersion)) {
      throw new ConflictException("Registra la formalización de la versión vigente antes de activar la tienda.");
    }
    if (application.status !== "approved" || !mandatoryDocumentsValidated(await documentVersions(tx, id))) {
      throw new ConflictException("Los documentos obligatorios deben estar validados.");
    }
    const owner = await tx.supplierMembership.findFirst({
      where: {
        customerId: application.customerId, storeId: record.store.id,
        revokedAt: null, acceptedAt: { not: null }, permissions: { has: "owner" },
      },
      select: { id: true },
    });
    if (!owner) throw new ConflictException("El postulante debe tener acceso vigente como titular de la tienda.");
    if (record.store.category === "Por definir") throw new ConflictException("El titular debe completar la categoría del negocio.");

    const published = await tx.store.updateMany({
      where: { id: record.store.id, isPublished: false, profileRevision: input.data.profileRevision },
      data: { isPublished: true },
    });
    if (!published.count) throw new ConflictException("La ficha cambió. Actualiza el expediente y revisa los datos antes de publicar.");
    const updated = await tx.supplierOnboarding.update({
      where: { applicationId: id },
      data: {
        activatedAt: await databaseTime(tx), activatedBy: actor.id, contractVersion: input.data.contractVersion,
      },
      select: onboardedStoreFields,
    });
    return serializeOnboarding(updated);
  }, { isolationLevel: "ReadCommitted" });
}

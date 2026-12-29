import { randomUUID } from "node:crypto";
import type { createPrismaClient } from "@ccraices/database/client";
import type { CustomerProfile } from "@ccraices/shared/customers";
import type { SupplierDocumentVersion, SupplierOnboardedStore } from "@ccraices/shared/suppliers";
import limits from "@ccraices/shared/supplier-documents.json";
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { databaseTime } from "../orders/order-state";
import { lockSupplierAccount } from "./supplier-access";
import { requireInternalChange } from "../internal/staff-access";
import { documentVersions } from "./supplier-documents";

type DB = ReturnType<typeof createPrismaClient>;
const inputSchema = z.strictObject({ unitNumber: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9-]{0,11}$/) });

export const onboardedStoreFields = {
  createdAt: true,
  activatedAt: true,
  contractVersion: true,
  formalizationReference: true,
  activator: { select: { name: true } },
  store: { select: {
    id: true, slug: true, name: true, unitNumber: true, isPublished: true,
    category: true, description: true, profileRevision: true,
  } },
} as const;

export function serializeOnboarding(record: {
  createdAt: Date; activatedAt: Date | null; formalizationReference: string | null;
  contractVersion: number | null;
  activator: { name: string } | null; store: SupplierOnboardedStore["store"];
}): SupplierOnboardedStore {
  const { store, createdAt, activatedAt, activator, formalizationReference, contractVersion } = record;
  return {
    store, createdAt: createdAt.toISOString(),
    activation: activatedAt ? { date: activatedAt.toISOString(), reviewer: activator?.name ?? null, reference: formalizationReference, contractVersion } : null,
  };
}

export function mandatoryDocumentsValidated(documents: SupplierDocumentVersion[]) {
  // documentVersions orders each kind with its newest version first.
  return limits.kinds.filter(kind => kind.required)
    .every(kind => documents.find(file => file.kind === kind.id)?.status === "accepted");
}

function storeSlug(name: string, id: string) {
  const prefix = name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").slice(0, 27).replace(/^-|-$/g, "");
  return (prefix || "tienda") + "-" + id;
}

export async function onboardSupplier(db: DB, actor: CustomerProfile, id: string, body: unknown) {
  if (!z.uuid().safeParse(id).success) throw new NotFoundException("Postulación no encontrada.");
  return db.$transaction(async tx => {
    await requireInternalChange(tx, actor, "applications.onboard");
    const application = await tx.supplierApplication.findUnique({
      where: { id, storeId: null, businessName: { not: null } },
      select: { customerId: true, businessName: true, status: true, customer: { select: { googleFirebaseUid: true } } },
    });
    if (!application?.businessName) throw new NotFoundException("Postulación no encontrada.");
    if (application.customerId === actor.id) throw new ForbiddenException("Otra persona de Raíces debe dar de alta tu tienda.");
    await lockSupplierAccount(tx, application.customerId);

    const existing = await tx.supplierOnboarding.findUnique({ where: { applicationId: id }, select: onboardedStoreFields });
    if (existing) return serializeOnboarding(existing);
    if (application.status !== "approved" || !mandatoryDocumentsValidated(await documentVersions(tx, id))) {
      throw new ConflictException("Valida los documentos obligatorios antes de crear la tienda.");
    }
    if (!application.customer.googleFirebaseUid) throw new ConflictException("La cuenta del postulante debe estar vinculada con Google.");
    const input = inputSchema.safeParse(body);
    if (!input.success) throw new BadRequestException("Ingresa un código de local de hasta 12 letras, números o guiones.");
    const current = await tx.supplierMembership.findFirst({
      where: { customerId: application.customerId, revokedAt: null }, select: { id: true },
    });
    if (current) throw new ConflictException("El postulante ya tiene acceso o una invitación a otra tienda.");

    const storeId = randomUUID();
    const now = await databaseTime(tx);
    const inserted = await tx.$executeRaw`
      INSERT INTO public.stores (id, slug, name, unit_number, category, theme_color, is_published, updated_at)
      VALUES (${storeId}::uuid, ${storeSlug(application.businessName, id)}, ${application.businessName},
        ${input.data.unitNumber}, 'Por definir', '#583524', FALSE, ${now})
      ON CONFLICT (unit_number) DO NOTHING
    `;
    if (!inserted) throw new ConflictException("Ese código de local ya está en uso.");
    await tx.$executeRaw`
      INSERT INTO public.supplier_memberships (customer_id, store_id, permissions, invited_at, accepted_at, expires_at)
      VALUES (${application.customerId}::uuid, ${storeId}::uuid, ARRAY['owner'],
        ${now}, ${now}, ${now}::timestamptz + INTERVAL '7 days')
    `;
    const record = await tx.supplierOnboarding.create({
      data: { applicationId: id, storeId, createdBy: actor.id }, select: onboardedStoreFields,
    });
    return serializeOnboarding(record);
  }, { isolationLevel: "ReadCommitted" });
}

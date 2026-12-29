import type { TeamPermission } from "@ccraices/shared/supplier-catalog";
import type { SupplierRegistration } from "@ccraices/shared/suppliers";
import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { z } from "zod";
import { CatalogDatabase } from "../catalog/catalog.database";
import { databaseTime } from "../orders/order-state";
import type { UploadedDocument } from "../uploads/private-document";
import { lockSupplierAccount, supplierDemoDatabase } from "./supplier-access";
import { dossierSchema, dossierSubmission, draftSchema, draftUpdate } from "./dossier";
import { documentDownload, readOwnDocuments, uploadDocument } from "./supplier-documents";
import { acceptOwnContract, readOwnContract } from "./supplier-contracts";

@Injectable()
export class SupplierRegistrationService {
  constructor(private readonly database: CatalogDatabase) {}

  async documents(customerId: string, id: string) {
    return readOwnDocuments(await supplierDemoDatabase(this.database.client), customerId, id);
  }

  async contract(customerId: string, id: string) {
    return readOwnContract(await supplierDemoDatabase(this.database.client), customerId, id);
  }

  async acceptContract(customerId: string, id: string, body: unknown) {
    return acceptOwnContract(await supplierDemoDatabase(this.database.client), customerId, id, body);
  }

  async saveDocument(customerId: string, id: string, body: unknown, file?: UploadedDocument) {
    return uploadDocument(await supplierDemoDatabase(this.database.client), customerId, id, body, file);
  }

  async downloadDocument(customerId: string, id: string, documentId: string) {
    return documentDownload(await supplierDemoDatabase(this.database.client), id, documentId, { customerId });
  }

  async read(customerId: string): Promise<SupplierRegistration> {
    const db = await supplierDemoDatabase(this.database.client);
    const [membership, application, draft] = await db.$transaction([
      db.supplierMembership.findFirst({
        where: { customerId, revokedAt: null },
        select: { id: true, permissions: true, acceptedAt: true, expiresAt: true, store: { select: { name: true, slug: true } } },
      }),
      db.supplierApplication.findFirst({
        where: { customerId, storeId: null }, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true, status: true, decision: true, createdAt: true, reviewedAt: true, businessName: true, dossier: true },
      }),
      db.supplierApplicationDraft.findUnique({ where: { customerId } }),
    ], { isolationLevel: "RepeatableRead" });
    const active = membership?.acceptedAt ? membership.store : null;
    return {
      storeName: active?.name ?? null,
      storeSlug: active?.slug ?? null,
      invitation: membership && !active && membership.expiresAt > await databaseTime(db) ? {
        id: membership.id, storeName: membership.store.name, storeSlug: membership.store.slug,
        expiresAt: membership.expiresAt.toISOString(), permissions: membership.permissions as TeamPermission[],
      } : null,
      application: application?.businessName ? {
        id: application.id, status: application.status, decision: application.decision, businessName: application.businessName,
        submittedAt: application.createdAt.toISOString(), reviewedAt: application.reviewedAt?.toISOString() ?? null,
        dossier: dossierSchema.safeParse(application.dossier).data ?? null,
      } : null,
      draft: draft && {
        id: draft.id, revision: draft.revision, sections: draftSchema.parse(draft.sections),
        updatedAt: draft.updatedAt.toISOString(),
      },
    };
  }

  async accept(customerId: string, body: unknown) {
    const input = z.strictObject({ invitationId: z.uuid(), decline: z.boolean().optional() }).safeParse(body);
    if (!input.success) throw new BadRequestException("Revisa la invitación.");
    const db = await supplierDemoDatabase(this.database.client);
    await db.$transaction(async tx => {
      await lockSupplierAccount(tx, customerId);
      const where = { id: input.data.invitationId, customerId, revokedAt: null, customer: { googleFirebaseUid: { not: null } } };
      const now = await databaseTime(tx);
      const updated = await tx.supplierMembership.updateMany({
        where: { ...where, acceptedAt: null, expiresAt: { gt: now } }, data: input.data.decline ? { revokedAt: now } : { acceptedAt: now },
      });
      if (!updated.count && (input.data.decline || !await tx.supplierMembership.findFirst({
        where: { ...where, acceptedAt: { not: null } }, select: { id: true },
      }))) throw new ConflictException("Esta invitación ya no está disponible para tu cuenta.");
    });
  }

  async saveDraft(customerId: string, body: unknown) {
    const parsed = draftUpdate.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Revisa los datos de esta sección antes de guardarla.");
    const { section, revision, values } = parsed.data;
    const db = await supplierDemoDatabase(this.database.client);
    await db.$transaction(async tx => {
      await lockSupplierAccount(tx, customerId);
      const hasOpenApplication = await tx.supplierApplication.findFirst({
        where: { customerId, storeId: null, status: { in: ["pending", "approved"] } }, select: { id: true },
      });
      if (hasOpenApplication) throw new ConflictException("Ya tienes una postulación en curso.");
      const draft = await tx.supplierApplicationDraft.findUnique({ where: { customerId } });
      if ((draft?.revision ?? 0) !== revision) {
        throw new ConflictException("El borrador cambió. Abre la postulación de nuevo para ver la última versión.");
      }
      const sections = { ...draftSchema.parse(draft?.sections ?? {}), [section]: values };
      if (draft) {
        await tx.supplierApplicationDraft.update({
          where: { id: draft.id }, data: { sections, revision: { increment: 1 } },
        });
      } else {
        await tx.supplierApplicationDraft.create({ data: { customerId, sections } });
      }
    });
  }

  async apply(customerId: string, body: unknown) {
    const parsed = dossierSubmission.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Revisa el expediente y confirma el envío.");
    const { draftId, revision } = parsed.data;
    const db = await supplierDemoDatabase(this.database.client);
    await db.$transaction(async tx => {
      await lockSupplierAccount(tx, customerId);
      const saved = await tx.supplierApplication.findUnique({
        where: { customerId_requestId: { customerId, requestId: draftId } }, select: { id: true },
      });
      if (saved) return;
      const pending = await tx.supplierApplication.findFirst({
        where: { customerId, storeId: null, status: { in: ["pending", "approved"] } }, select: { id: true },
      });
      if (pending) throw new ConflictException("Ya tienes una postulación en curso.");
      const draft = await tx.supplierApplicationDraft.findUnique({ where: { id: draftId, customerId, revision } });
      if (!draft) throw new ConflictException("El borrador cambió. Abre la postulación de nuevo para ver la última versión.");
      const dossier = dossierSchema.safeParse(draft.sections);
      if (!dossier.success) throw new BadRequestException("Completa los datos de contacto, ubicación y negocio.");
      const { businessName, reason } = dossier.data.business;
      await tx.$executeRaw`
        INSERT INTO public.supplier_applications (customer_id, business_name, request_id, reason, dossier)
        VALUES (${customerId}::uuid, ${businessName}, ${draftId}::uuid, ${reason}, ${JSON.stringify(dossier.data)}::jsonb)
      `;
      await tx.supplierApplicationDraft.delete({ where: { id: draft.id } });
    }, { isolationLevel: "ReadCommitted" });
    return this.read(customerId);
  }
}

import type { createPrismaClient } from "@ccraices/database/client";
import type { CustomerProfile } from "@ccraices/shared/customers";
import type { SupplierDocumentVersion } from "@ccraices/shared/suppliers";
import limits from "@ccraices/shared/supplier-documents.json";
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { z } from "zod";
import { databaseTime } from "../orders/order-state";
import { readPrivateDocument, type UploadedDocument } from "../uploads/private-document";
import { scanUpload } from "../uploads/scan";
import { lockSupplierAccount } from "./supplier-access";
import { requireInternalChange, requireInternalPermission } from "../internal/staff-access";

type DB = ReturnType<typeof createPrismaClient>;
type DocumentReader = Pick<DB, "supplierApplication" | "supplierDocumentVersion">;
const fields = {
  id: true, kind: true, version: true, name: true, byteSize: true,
  status: true, uploadedAt: true, reviewedAt: true, reason: true,
} as const;
const uuid = z.uuid();
const uploadSchema = z.strictObject({
  kind: z.string().refine(kind => limits.kinds.some(item => item.id === kind)),
  name: z.string().max(limits.maxNameLength),
  replaces: uuid.optional(),
});
const correctionReason = z.string().trim().overwrite(value => value.replace(/\r\n?/g, "\n")).min(3).max(500)
  .regex(/^[^\u0000-\u0009\u000b-\u001f\u007f]+$/u);
const reviewSchema = z.discriminatedUnion("decision", [
  z.strictObject({ decision: z.literal("accept") }),
  z.strictObject({ decision: z.literal("correction"), reason: correctionReason }),
]);

export const SupplierDocumentUpload = FileInterceptor("file", {
  limits: { files: 1, fileSize: limits.maxBytes + 1, fields: 3, fieldSize: 1024, parts: 5 },
});

async function approvedApplication(db: DocumentReader, id: string, customerId?: string) {
  if (!uuid.safeParse(id).success) throw new NotFoundException("Expediente no disponible.");
  const row = await db.supplierApplication.findUnique({
    where: { id, status: "approved", storeId: null, customerId }, select: { customerId: true },
  });
  if (!row) throw new NotFoundException("Expediente no disponible.");
  return row;
}

export async function documentVersions(db: Pick<DB, "supplierDocumentVersion">, applicationId: string): Promise<SupplierDocumentVersion[]> {
  const rows = await db.supplierDocumentVersion.findMany({
    where: { applicationId }, select: fields, orderBy: [{ kind: "asc" }, { version: "desc" }],
  });
  return rows.map(row => ({ ...row, uploadedAt: row.uploadedAt.toISOString(), reviewedAt: row.reviewedAt?.toISOString() ?? null }));
}

export async function readOwnDocuments(db: DB, customerId: string, id: string) {
  await approvedApplication(db, id, customerId);
  return documentVersions(db, id);
}

function latestVersion(db: DocumentReader, applicationId: string, kind: string) {
  return db.supplierDocumentVersion.findFirst({
    where: { applicationId, kind }, orderBy: { version: "desc" }, select: { id: true, status: true, version: true },
  });
}

function checkReplacement(latest: Awaited<ReturnType<typeof latestVersion>>, replaces: string | undefined) {
  if (latest?.id !== replaces || (latest && latest.status !== "correction")) {
    throw new ConflictException("El documento cambió o ya está en revisión. Actualiza el expediente.");
  }
}

export async function uploadDocument(db: DB, customerId: string, id: string, body: unknown, file?: UploadedDocument) {
  const input = uploadSchema.safeParse(body);
  if (!input.success || !file) throw new BadRequestException("Elige un documento PDF, JPG o PNG.");
  const { kind, name, replaces } = input.data;
  await approvedApplication(db, id, customerId);
  checkReplacement(await latestVersion(db, id, kind), replaces);
  const document = readPrivateDocument(name, file, limits);
  await scanUpload(file.buffer);
  await db.$transaction(async tx => {
    await lockSupplierAccount(tx, customerId);
    await approvedApplication(tx, id, customerId);
    const latest = await latestVersion(tx, id, kind);
    checkReplacement(latest, replaces);
    const version = (latest?.version ?? 0) + 1;
    const uploadedAt = await databaseTime(tx);
    await tx.$executeRaw`
      INSERT INTO public.supplier_document_versions (application_id, kind, version, name, byte_size, content, uploaded_at)
      VALUES (${id}::uuid, ${kind}, ${version}, ${document.name}, ${document.byteSize}, ${document.content}, ${uploadedAt})
    `;
  });
  return { saved: true };
}

export async function reviewDocument(db: DB, actor: CustomerProfile, applicationId: string, documentId: string, body: unknown) {
  const input = reviewSchema.safeParse(body);
  if (!input.success) throw new BadRequestException("Selecciona una decisión. Si pides una corrección, escribe el motivo.");
  if (!uuid.safeParse(documentId).success) throw new NotFoundException("Documento no encontrado.");
  await db.$transaction(async tx => {
    await requireInternalChange(tx, actor, "documents.review");
    const { customerId } = await approvedApplication(tx, applicationId);
    if (customerId === actor.id) throw new ForbiddenException("Otra persona debe revisar tus documentos.");
    await lockSupplierAccount(tx, customerId);
    const result = await tx.supplierDocumentVersion.updateMany({
      where: { id: documentId, applicationId, status: "pending" },
      data: {
        status: input.data.decision === "accept" ? "accepted" : "correction",
        reason: input.data.decision === "correction" ? input.data.reason : null,
        reviewedAt: await databaseTime(tx), reviewedBy: actor.id,
      },
    });
    if (!result.count) throw new ConflictException("Este documento no está pendiente de revisión. Actualiza el expediente.");
  });
  return { saved: true };
}

export async function documentDownload(db: DB, applicationId: string, documentId: string,
  access: { customerId: string } | { administrator: CustomerProfile },
) {
  if (!uuid.safeParse(documentId).success) throw new NotFoundException("Documento no encontrado.");
  return db.$transaction(async tx => {
    if ("administrator" in access) await requireInternalPermission(tx, access.administrator, "documents.read");
    await approvedApplication(tx, applicationId, "customerId" in access ? access.customerId : undefined);
    const file = await tx.supplierDocumentVersion.findUnique({
      where: { id: documentId, applicationId }, select: { name: true, byteSize: true, content: true },
    });
    if (!file) throw new NotFoundException("Documento no encontrado.");
    return file;
  }, { isolationLevel: "RepeatableRead" });
}

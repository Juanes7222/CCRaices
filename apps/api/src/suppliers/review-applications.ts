import type { createPrismaClient } from "@ccraices/database/client";
import type { CustomerProfile } from "@ccraices/shared/customers";
import type { SupplierApplicationInbox, SupplierApplicationReview, SupplierApplicationSummary } from "@ccraices/shared/suppliers";
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { databaseTime } from "../orders/order-state";
import { dossierSchema } from "./dossier";
import { lockSupplierAccount } from "./supplier-access";
import { hasPermission, requireInternalChange, requireInternalPermission } from "../internal/staff-access";
import { documentVersions } from "./supplier-documents";
import { readContractVersions } from "./supplier-contracts";
import { mandatoryDocumentsValidated, onboardedStoreFields, serializeOnboarding } from "./onboard-supplier";

type DB = ReturnType<typeof createPrismaClient>;
const inboxSchema = z.object({
  status: z.enum(["pending", "approved", "declined", "all", "documents"]),
  page: z.string().regex(/^[1-9]\d{0,3}$/).transform(Number),
  query: z.string().trim().max(120).regex(/^[^\p{Cc}]*$/u),
  order: z.enum(["default", "asc", "desc"]),
});
const decisionSchema = z.strictObject({
  action: z.enum(["approve", "decline"]),
  reason: z.string().trim().overwrite(value => value.replace(/\r\n?/g, "\n")).min(3).max(500)
    .regex(/^[^\u0000-\u0009\u000b-\u001f\u007f]+$/u),
});
const newBusinesses = { storeId: null, businessName: { not: null } } as const;
const summaryFields = { id: true, businessName: true, status: true, createdAt: true, customer: { select: { name: true } } } as const;

function summarize(row: {
  id: string; businessName: string | null; status: SupplierApplicationSummary["status"]; createdAt: Date; customer: { name: string };
}): SupplierApplicationSummary {
  return { id: row.id, businessName: row.businessName ?? "Negocio sin nombre", status: row.status,
    submittedAt: row.createdAt.toISOString(), applicantName: row.customer.name };
}

function checkId(id: string) {
  if (!z.uuid().safeParse(id).success) throw new NotFoundException("Postulación no encontrada.");
}

export async function listApplications(db: DB, actor: CustomerProfile, input: unknown): Promise<SupplierApplicationInbox> {
  const filters = inboxSchema.safeParse(input);
  if (!filters.success) throw new BadRequestException("Filtro de postulaciones inválido.");
  const { status, page, query, order } = filters.data;
  const match = { contains: query.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const };
  const base = query ? { ...newBusinesses, OR: [{ businessName: match }, { customer: { name: match } }] } : newBusinesses;
  const withDocuments = { ...base, status: "approved", documents: { some: { status: "pending" } } } as const;
  const where = status === "documents" ? withDocuments : status === "all" ? base : { ...base, status };
  const direction = order === "default" ? status === "pending" ? "asc" : "desc" : order;
  const byDecision = order === "default" && (status === "approved" || status === "declined");
  const pageSize = 20;
  return db.$transaction(async tx => {
    const access = await requireInternalPermission(tx, actor, "applications.read");
    const readDocuments = hasPermission(access, "documents.read");
    if (status === "documents" && !readDocuments) throw new ForbiddenException("Tu cuenta no tiene permiso para consultar documentos.");
    const groups = await tx.supplierApplication.groupBy({ by: ["status"], where: base, _count: true });
    const documents = readDocuments ? await tx.supplierApplication.count({ where: withDocuments }) : 0;
    const counts = { all: 0, pending: 0, approved: 0, declined: 0, documents };
    for (const group of groups) {
      counts[group.status] = group._count;
      counts.all += group._count;
    }
    const rows = await tx.supplierApplication.findMany({
      where,
      select: { ...summaryFields, ...(readDocuments && !["declined", "pending"].includes(status) ? {
        _count: { select: { documents: { where: { status: "pending" } } } },
      } : {}) },
      orderBy: [byDecision ? { reviewedAt: direction } : { createdAt: direction }, { id: direction }],
      skip: (page - 1) * pageSize, take: pageSize + 1,
    });
    return {
      applications: rows.slice(0, pageSize).map(row => ({
        ...summarize(row), documentsPending: row._count?.documents,
      })),
      counts, hasMore: rows.length > pageSize,
    };
  }, { isolationLevel: "RepeatableRead" });
}

export async function applicationDetail(db: DB, actor: CustomerProfile, id: string): Promise<SupplierApplicationReview> {
  checkId(id);
  return db.$transaction(async tx => {
    const access = await requireInternalPermission(tx, actor, "applications.read");
    const permissions = access.permissions.filter(permission => hasPermission(access, permission));
    const row = await tx.supplierApplication.findUnique({
      where: { id, ...newBusinesses },
      select: { ...summaryFields, customerId: true, customer: { select: { name: true, email: true, googleFirebaseUid: true } },
        onboarding: { select: onboardedStoreFields },
        reason: true, dossier: true, decision: true, reviewedAt: true, reviewer: { select: { name: true } } },
    });
    if (!row) throw new NotFoundException("Postulación no encontrada.");
    const documents = row.status === "approved" ? await documentVersions(tx, id) : [];
    const documentsReady = mandatoryDocumentsValidated(documents);
    return { ...summarize(row), permissions, documentsReady, applicantEmail: row.customer.email, ownApplication: row.customerId === actor.id,
      businessActivity: row.reason, dossier: dossierSchema.safeParse(row.dossier).data ?? null,
      decision: row.decision, reviewedAt: row.reviewedAt?.toISOString() ?? null, reviewedByName: row.reviewer?.name ?? null,
      documents: permissions.includes("documents.read") ? documents : [], onboarding: row.onboarding ? serializeOnboarding(row.onboarding) : null,
      contracts: row.status === "approved" && permissions.includes("contracts.read") ? await readContractVersions(tx, id, true) : [],
      canOnboard: !row.onboarding && row.status === "approved" && row.customerId !== actor.id && Boolean(row.customer.googleFirebaseUid)
        && documentsReady && permissions.includes("applications.onboard") };
  }, { isolationLevel: "RepeatableRead" });
}

export async function reviewApplication(db: DB, id: string, status: "approved" | "declined", reason: string | null, actor?: CustomerProfile) {
  checkId(id);
  await db.$transaction(async tx => {
    if (actor) await requireInternalChange(tx, actor, "applications.review");
    const application = await tx.supplierApplication.findUnique({ where: { id, ...newBusinesses }, select: { customerId: true } });
    if (!application) throw new NotFoundException("Postulación no encontrada.");
    if (actor?.id === application.customerId) throw new ForbiddenException("Otra persona debe revisar tu postulación.");
    await lockSupplierAccount(tx, application.customerId);
    const result = await tx.supplierApplication.updateMany({
      where: { id, ...newBusinesses, status: "pending" },
      data: { status, decision: reason, reviewedAt: await databaseTime(tx), reviewedBy: actor?.id ?? null },
    });
    if (!result.count) throw new ConflictException("La postulación ya se revisó. Vuelve a abrir el expediente para ver la decisión.");
  });
  return { saved: true };
}

export function decideApplication(db: DB, actor: CustomerProfile, id: string, body: unknown) {
  const input = decisionSchema.safeParse(body);
  if (!input.success) throw new BadRequestException("Elige una decisión y escribe un motivo de 3 a 500 caracteres.");
  return reviewApplication(db, id, input.data.action === "approve" ? "approved" : "declined", input.data.reason, actor);
}

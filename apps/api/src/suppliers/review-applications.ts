import type { createPrismaClient } from "@ccraices/database/client";
import type { CustomerProfile } from "@ccraices/shared/customers";
import type { SupplierApplicationInbox, SupplierApplicationReview, SupplierApplicationSummary } from "@ccraices/shared/suppliers";
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { databaseTime } from "../orders/order-state";
import { dossierSchema } from "./dossier";
import { lockSupplierAccount } from "./supplier-access";

type DB = ReturnType<typeof createPrismaClient>;
const statusSchema = z.enum(["pending", "approved", "declined"]);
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

async function requireCreator(db: Pick<DB, "catalogCreator">, actor: CustomerProfile) {
  if (!actor.googleConnected || !await db.catalogCreator.findUnique({ where: { customerId: actor.id }, select: { customerId: true } })) {
    throw new ForbiddenException("Tu cuenta no tiene acceso a las postulaciones.");
  }
}

function checkId(id: string) {
  if (!z.uuid().safeParse(id).success) throw new NotFoundException("Postulación no encontrada.");
}

export async function listApplications(db: DB, actor: CustomerProfile, statusInput: string, pageInput: string): Promise<SupplierApplicationInbox> {
  const status = statusSchema.safeParse(statusInput);
  if (!status.success || !/^[1-9]\d{0,3}$/.test(pageInput)) throw new BadRequestException("Filtro de postulaciones inválido.");
  const pageSize = 20;
  return db.$transaction(async tx => {
    await requireCreator(tx, actor);
    const groups = await tx.supplierApplication.groupBy({ by: ["status"], where: newBusinesses, _count: true });
    const counts = { pending: 0, approved: 0, declined: 0 };
    for (const group of groups) counts[group.status] = group._count;
    const rows = await tx.supplierApplication.findMany({
      where: { ...newBusinesses, status: status.data },
      select: summaryFields,
      orderBy: status.data === "pending"
        ? [{ createdAt: "asc" }, { id: "asc" }]
        : [{ reviewedAt: "desc" }, { id: "desc" }],
      skip: (Number(pageInput) - 1) * pageSize, take: pageSize + 1,
    });
    return { applications: rows.slice(0, pageSize).map(summarize), counts, hasMore: rows.length > pageSize };
  }, { isolationLevel: "RepeatableRead" });
}

export async function applicationDetail(db: DB, actor: CustomerProfile, id: string): Promise<SupplierApplicationReview> {
  checkId(id);
  return db.$transaction(async tx => {
    await requireCreator(tx, actor);
    const row = await tx.supplierApplication.findUnique({
      where: { id, ...newBusinesses },
      select: { ...summaryFields, customerId: true, customer: { select: { name: true, email: true } },
        reason: true, dossier: true, decision: true, reviewedAt: true, reviewer: { select: { name: true } } },
    });
    if (!row) throw new NotFoundException("Postulación no encontrada.");
    return { ...summarize(row), applicantEmail: row.customer.email, ownApplication: row.customerId === actor.id,
      businessActivity: row.reason, dossier: dossierSchema.safeParse(row.dossier).data ?? null,
      decision: row.decision, reviewedAt: row.reviewedAt?.toISOString() ?? null, reviewedByName: row.reviewer?.name ?? null };
  }, { isolationLevel: "RepeatableRead" });
}

export async function reviewApplication(db: DB, id: string, status: "approved" | "declined", reason: string | null, actor?: CustomerProfile) {
  checkId(id);
  await db.$transaction(async tx => {
    if (actor) await requireCreator(tx, actor);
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

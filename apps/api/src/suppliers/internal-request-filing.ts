import { createHash } from "node:crypto";
import type { createPrismaClient } from "@ccraices/database/client";
import type { CustomerProfile } from "@ccraices/shared/customers";
import type { InternalCaseDetail, InternalRequestOptions, InternalRequestType } from "@ccraices/shared/internal-inbox";
import limits from "@ccraices/shared/pqrs-attachments.json";
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import { z } from "zod";
import { hasPermission, requireInternalChange, requireInternalPermission } from "../internal/staff-access";
import { readPrivateDocument, type UploadedDocument } from "../uploads/private-document";
import { scanUpload } from "../uploads/scan";

type DB = ReturnType<typeof createPrismaClient>;
const typeFields = { code: true, name: true, category: { select: { code: true, name: true, requiresAdminApproval: true } } } as const;
const line = (min: number, max: number) => z.string().trim().min(min).max(max).regex(/^[^\p{Cc}]+$/u);
const filing = z.strictObject({
  requestKey: z.uuidv4(), typeCode: z.string().regex(/^SOL-(0[1-9]|1\d|2[0-5])$/),
  subject: line(4, 120), requester: line(2, 120),
  description: z.string().trim().min(10).max(4000).regex(/^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+$/u),
  evidenceNames: z.string().max(1024).optional(),
});

export const InternalRequestEvidenceUpload = FilesInterceptor("evidence", limits.maxFiles, {
  limits: { files: limits.maxFiles, fileSize: limits.maxBytes + 1, fields: 6, fieldSize: 24_000, parts: 9 },
});

function requestType(row: { code: string; name: string | null; category: { code: string; name: string | null; requiresAdminApproval: boolean } | null }): InternalRequestType {
  if (!row.name || !row.category?.name) throw new BadRequestException("Selecciona un tipo de solicitud del catálogo oficial.");
  return { code: row.code, name: row.name, category: { ...row.category, name: row.category.name } };
}

export async function internalRequestOptions(db: DB, actor: CustomerProfile): Promise<InternalRequestOptions> {
  const access = await requireInternalPermission(db, actor, "requests.create");
  const rows = await db.requestType.findMany({
    where: { name: { not: null }, category: { name: { not: null } } }, orderBy: { code: "asc" }, select: typeFields,
  });
  return { types: rows.map(requestType), canAttach: hasPermission(access, "requests.attach") };
}

export function readRequestEvidence(value: string | undefined, files: UploadedDocument[]) {
  let names: string[];
  try {
    names = z.array(z.string()).length(files.length).parse(JSON.parse(value ?? "[]"));
  } catch {
    throw new BadRequestException("Revisa los nombres de las evidencias.");
  }
  return files.map((file, position) => ({ ...readPrivateDocument(names[position], file, limits), position }));
}

export async function lockInternalRequest(tx: Pick<DB, "$queryRaw">, id: string) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"raices:internal-request:" + id.toLowerCase()}, 0))::text`;
}

export async function fileInternalRequest(db: DB, actor: CustomerProfile, body: unknown, files: UploadedDocument[] = []) {
  const parsed = filing.safeParse(body);
  if (!parsed.success) throw new BadRequestException("Revisa el tipo de solicitud, el solicitante, el asunto y la descripción.");
  const profile = await requireInternalPermission(db, actor, "requests.create");
  if (files.length && !hasPermission(profile, "requests.attach")) {
    throw new ForbiddenException("Tu cuenta no tiene permiso para adjuntar evidencias.");
  }
  const { evidenceNames, ...input } = parsed.data;
  const evidence = readRequestEvidence(evidenceNames, files);
  const digest = createHash("sha256").update(JSON.stringify({
    ...input,
    evidence: evidence.map(file => ({ name: file.name, hash: createHash("sha256").update(file.content).digest("hex") })),
  })).digest("hex");
  for (const file of evidence) await scanUpload(file.content);
  return db.$transaction(async tx => {
    const access = await requireInternalChange(tx, actor, "requests.create");
    if (evidence.length && !hasPermission(access, "requests.attach")) {
      throw new ForbiddenException("Tu cuenta no tiene permiso para adjuntar evidencias.");
    }
    const saved = await tx.internalRequest.findUnique({ where: { filerId_requestKey: { filerId: actor.id, requestKey: input.requestKey } },
      select: { id: true, requestDigest: true } });
    if (saved) {
      if (saved.requestDigest !== digest) throw new ConflictException("La solicitud ya se radicó con otros datos. Abre una radicación nueva.");
      return { id: saved.id };
    }
    const type = await tx.requestType.findUnique({ where: { code: input.typeCode }, select: typeFields });
    if (!type) throw new BadRequestException("Selecciona un tipo de solicitud del catálogo oficial.");
    requestType(type);
    return tx.internalRequest.create({
      data: { ...input, filerId: actor.id, filerName: actor.name, requestDigest: digest,
        evidence: evidence.length ? { createMany: { data: evidence } } : undefined },
      select: { id: true },
    });
  });
}

export async function internalFiling(db: Pick<DB, "internalRequest">, id: string): Promise<NonNullable<InternalCaseDetail["filing"]>> {
  const row = await db.internalRequest.findUniqueOrThrow({
    where: { id }, select: { type: { select: typeFields }, requester: true, description: true, filerName: true, createdAt: true,
      evidence: { where: { workRevision: null }, orderBy: { position: "asc" }, select: { id: true, name: true, byteSize: true } } },
  });
  return { type: requestType(row.type), requester: row.requester, description: row.description,
    filer: row.filerName, createdAt: row.createdAt.toISOString(), evidence: row.evidence };
}

export function internalRequestEvidence(db: DB, actor: CustomerProfile, id: string, evidenceId: string) {
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(evidenceId).success) throw new NotFoundException("Evidencia no encontrada.");
  return db.$transaction(async tx => {
    await requireInternalPermission(tx, actor, "requests.read");
    const file = await tx.internalRequestEvidence.findUnique({ where: { id: evidenceId, requestId: id },
      select: { name: true, byteSize: true, content: true } });
    if (!file) throw new NotFoundException("Evidencia no encontrada.");
    return file;
  }, { isolationLevel: "RepeatableRead" });
}

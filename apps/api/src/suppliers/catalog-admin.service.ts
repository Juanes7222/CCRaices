import { randomUUID } from "node:crypto";
import { createPrismaClient } from "@ccraices/database/client";
import type { CustomerProfile } from "@ccraices/shared/customers";
import type { CatalogAdminAccess, CatalogAdminDetail, CatalogAdminQueue, CatalogCapability, CatalogRequestKind } from "@ccraices/shared/supplier-catalog";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, type OnApplicationShutdown } from "@nestjs/common";
import { z } from "zod";
import { databaseTime, lockStoreCheckout } from "../orders/order-state";
import { photoCropSchema, preparePhoto, type PhotoFile } from "../uploads/photo";
import { readProfileImage, readStoreProfile, saveStoreProfile } from "./store-profile";
import { checkAccount, manageTeam, readTeam } from "./team";
import { directSchema } from "./catalog-request-input";
import { applicationDetail, decideApplication, listApplications } from "./review-applications";
import { onboardSupplier } from "./onboard-supplier";
import { activateSupplierStore } from "./activate-supplier-store";
import { updateSupplierContract } from "./supplier-contracts";
import { readInternalInbox } from "./internal-inbox";
import { fileInternalRequest, internalRequestEvidence, internalRequestOptions } from "./internal-request-filing";
import { recordRequestWork } from "./internal-request-work";
import { advanceReturn, decideOrderReturn, internalRefundReceipt } from "../support/pqrs-returns";
import type { UploadedDocument } from "../uploads/private-document";
import { readInternalCase, readReturnEvidence, updateInternalCase } from "./internal-case-management";
import { countUnreadCaseNotifications, markCaseNotificationRead, readCaseNotifications } from "./internal-notifications";
import { documentDownload, reviewDocument } from "./supplier-documents";
import { decideCatalog, publish, replaceCatalogVersion } from "./review-catalog";
import { lockSupplierAccount, supplierDemoDatabase } from "./supplier-access";
import { configuredAccess, hasPermission, lockInternalAccess, requireInternalProfile, rolePermissions } from "../internal/staff-access";
import { changeInternalEmployee, createInternalEmployee, listInternalStaff } from "../internal/manage-staff";
import { catalogRequestDetail, readBaseline, summarizeCatalogRequest, type Baseline } from "./supplier-catalog.service";

type DB = ReturnType<typeof createPrismaClient>;
type Reader = Pick<DB, "catalogCreator" | "catalogGrant" | "supplierMembership" | "internalStaffAccess">;
type Tx = Pick<DB, "$executeRaw">;
const permission = z.enum(["review", "publish", "edit_copy", "owner", "create_product", "edit_details", "change_price", "adjust_stock", "retire_product"]);
const capabilities = {
  "SOL-01": "create_product", "SOL-02": "edit_details", "SOL-03": "change_price",
  "SOL-04": "adjust_stock", "SOL-13": "retire_product",
} satisfies Record<CatalogRequestKind, CatalogCapability>;
const changes = z.union([
  z.strictObject({ draftId: z.uuidv4(), revision: z.int().positive() }),
  z.strictObject({
    change: directSchema, sku: z.string().min(1).max(64), versionId: z.uuid(), onHand: z.int().nonnegative(),
    photo: z.literal("replace").optional(), crop: photoCropSchema.optional(),
  }),
]);

const queueStatus = z.enum(["submitted", "approved", "declined", "published"]);
const decisions = z.strictObject({
  action: z.enum(["approve", "decline", "publish"]),
  reason: z.string().trim().max(500).optional(),
}).refine(value => value.action !== "decline" || (value.reason?.length ?? 0) >= 3);
const copyChange = z.strictObject({
  versionId: z.uuid(),
  name: z.string().trim().min(2).max(160).regex(/^[^\p{Cc}]+$/u),
  description: z.string().trim().min(10).max(2500),
});

async function authorization(db: Reader, customer: CustomerProfile) {
  if (!customer.googleConnected) return { creator: false, grants: [], internal: null };
  const [creator, grants, memberships, internal] = await Promise.all([
    db.catalogCreator.findUnique({ where: { customerId: customer.id }, select: { customerId: true } }),
    db.catalogGrant.findMany({
      where: { customerId: customer.id, revokedAt: null }, select: { capability: true, storeId: true, grantedAt: true },
    }),
    db.supplierMembership.findMany({ where: { customerId: customer.id, revokedAt: null, acceptedAt: { not: null } }, select: { storeId: true, permissions: true } }),
    configuredAccess(db, customer.id),
  ]);
  const assigned = memberships.flatMap(member => member.permissions.flatMap(value => {
    const capability = permission.safeParse(value);
    return capability.success ? [{ capability: capability.data, storeId: member.storeId }] : [];
  }));
  // Preserve standalone administrative grants predating store teams.
  const standalone = grants.filter(grant => grant.capability === "review" || grant.capability === "publish");
  return { creator: Boolean(creator) && !internal, grants: [...assigned, ...standalone],
    internal: internal ? { permissions: internal.active ? rolePermissions(internal.role, internal.permissions) : [] } : null };
}

function allowed(access: Awaited<ReturnType<typeof authorization>>, capability: CatalogCapability, storeId: string) {
  return access.creator || access.grants.some(grant => grant.storeId === storeId && (grant.capability === capability || grant.capability === "owner" || (capability === "edit_copy" && grant.capability === "edit_details")));
}

function inboxStores(access: Awaited<ReturnType<typeof authorization>>) {
  return access.internal ? [] : access.grants.filter(grant => ["review", "publish", "owner"].includes(grant.capability)).map(grant => grant.storeId);
}

function readsCatalog(access: Awaited<ReturnType<typeof authorization>>) {
  return access.internal ? hasPermission(access.internal, "catalog.read") : access.creator;
}

function actsOnCatalog(access: Awaited<ReturnType<typeof authorization>>, action: "review" | "publish", storeId: string) {
  return access.internal ? hasPermission(access.internal, `catalog.${action}`) : allowed(access, action, storeId);
}

function checkId(id: string) {
  if (!z.uuidv4().safeParse(id).success) throw new NotFoundException("Solicitud no encontrada.");
}

async function audit(tx: Tx, data: {
  actorId: string; storeId: string; action: string; subjectId: string; details: Record<string, unknown>;
}) {
  await tx.$executeRaw`
    INSERT INTO public.catalog_audit_events (id, actor_id, store_id, action, subject_id, details)
    VALUES (${randomUUID()}::uuid, ${data.actorId}::uuid, ${data.storeId}::uuid, ${data.action},
      ${data.subjectId}::uuid, ${JSON.stringify(data.details)}::jsonb)
  `;
}

@Injectable()
export class CatalogAdminService implements OnApplicationShutdown {
  private readonly db = process.env.CATALOG_ADMIN_DATABASE_URL && createPrismaClient(process.env.CATALOG_ADMIN_DATABASE_URL) || undefined;

  async onApplicationShutdown() {
    await this.db?.$disconnect();
  }

  async applications(customer: CustomerProfile, status: string, page: string, query: string, order: string) {
    return listApplications(await supplierDemoDatabase(this.db), customer, { status, page, query, order });
  }

  async requireInternalAccess(customer: CustomerProfile) {
    return requireInternalProfile(await supplierDemoDatabase(this.db), customer);
  }

  async staff(customer: CustomerProfile) {
    return listInternalStaff(await supplierDemoDatabase(this.db), customer);
  }

  async addEmployee(customer: CustomerProfile, body: unknown) {
    return createInternalEmployee(await supplierDemoDatabase(this.db), customer, body);
  }

  async changeEmployee(customer: CustomerProfile, id: string, body: unknown) {
    return changeInternalEmployee(await supplierDemoDatabase(this.db), customer, id, body);
  }

  async internalInbox(customer: CustomerProfile, query: unknown) {
    return readInternalInbox(await supplierDemoDatabase(this.db), customer, query);
  }

  async requestOptions(customer: CustomerProfile) {
    return internalRequestOptions(await supplierDemoDatabase(this.db), customer);
  }

  async fileRequest(customer: CustomerProfile, body: unknown, files?: UploadedDocument[]) {
    return fileInternalRequest(await supplierDemoDatabase(this.db), customer, body, files);
  }

  async recordRequestWork(customer: CustomerProfile, id: string, body: unknown, files?: UploadedDocument[]) {
    return recordRequestWork(await supplierDemoDatabase(this.db), customer, id, body, files);
  }

  async requestEvidence(customer: CustomerProfile, id: string, evidenceId: string) {
    return internalRequestEvidence(await supplierDemoDatabase(this.db), customer, id, evidenceId);
  }

  async internalCase(customer: CustomerProfile, source: string, id: string) {
    return readInternalCase(await supplierDemoDatabase(this.db), customer, source, id);
  }

  async returnEvidence(customer: CustomerProfile, caseId: string, attachmentId: string) {
    return readReturnEvidence(await supplierDemoDatabase(this.db), customer, caseId, attachmentId);
  }

  async changeInternalCase(customer: CustomerProfile, source: string, id: string, body: unknown) {
    return updateInternalCase(await supplierDemoDatabase(this.db), customer, source, id, body);
  }

  async decidePqrsReturn(customer: CustomerProfile, id: string, body: unknown) {
    return decideOrderReturn(await supplierDemoDatabase(this.db), { internal: customer }, id, body);
  }

  async recordReturnProgress(customer: CustomerProfile, id: string, body: unknown, file?: UploadedDocument) {
    return advanceReturn(await supplierDemoDatabase(this.db), { internal: customer }, id, body, file);
  }

  async refundReceipt(customer: CustomerProfile, id: string) {
    return internalRefundReceipt(await supplierDemoDatabase(this.db), customer, id);
  }

  async caseNotifications(customer: CustomerProfile, query: unknown) {
    return readCaseNotifications(await supplierDemoDatabase(this.db), customer, query);
  }

  async unreadCaseNotifications(customer: CustomerProfile) {
    return countUnreadCaseNotifications(await supplierDemoDatabase(this.db), customer);
  }

  async readCaseNotification(customer: CustomerProfile, id: string) {
    return markCaseNotificationRead(await supplierDemoDatabase(this.db), customer, id);
  }

  async application(customer: CustomerProfile, id: string) {
    return applicationDetail(await supplierDemoDatabase(this.db), customer, id);
  }

  async reviewApplication(customer: CustomerProfile, id: string, body: unknown) {
    return decideApplication(await supplierDemoDatabase(this.db), customer, id, body);
  }

  async onboardSupplier(customer: CustomerProfile, id: string, body: unknown) {
    return onboardSupplier(await supplierDemoDatabase(this.db), customer, id, body);
  }

  async activateSupplierStore(customer: CustomerProfile, id: string, body: unknown) {
    return activateSupplierStore(await supplierDemoDatabase(this.db), customer, id, body);
  }

  async updateSupplierContract(customer: CustomerProfile, id: string, body: unknown) {
    return updateSupplierContract(await supplierDemoDatabase(this.db), customer, id, body);
  }

  async downloadApplicationDocument(customer: CustomerProfile, id: string, documentId: string) {
    return documentDownload(await supplierDemoDatabase(this.db), id, documentId, { administrator: customer });
  }

  async reviewApplicationDocument(customer: CustomerProfile, id: string, documentId: string, body: unknown) {
    return reviewDocument(await supplierDemoDatabase(this.db), customer, id, documentId, body);
  }

  async access(customer: CustomerProfile, slug?: string): Promise<CatalogAdminAccess> {
    if (!this.db || !customer.googleConnected) return { creator: false, inbox: false, editCopy: false, owner: false, direct: [] };
    const db = await supplierDemoDatabase(this.db);
    const access = await authorization(db, customer);
    const store = slug && await db.store.findUnique({ where: { slug }, select: { id: true } });
    return {
      creator: access.creator, inbox: readsCatalog(access) || inboxStores(access).length > 0,
      owner: access.grants.some(g => g.capability === "owner" && (!slug || g.storeId === (store && store.id))),
      direct: store ? (Object.keys(capabilities) as CatalogRequestKind[]).filter(kind => allowed(access, capabilities[kind], store.id)) : [],
      editCopy: Boolean(store && allowed(access, "edit_copy", store.id)),
    };
  }

  async queue(customer: CustomerProfile, statusInput: string, pageInput: string, storeSlug?: string): Promise<CatalogAdminQueue> {
    const status = queueStatus.safeParse(statusInput);
    if (!status.success || !/^[1-9]\d{0,3}$/.test(pageInput)) throw new BadRequestException("Filtro inválido.");
    const db = await supplierDemoDatabase(this.db);
    return db.$transaction(async tx => {
      const access = await authorization(tx, customer);
      const stores = inboxStores(access);
      const global = readsCatalog(access);
      if (!global && !stores.length) throw new ForbiddenException("Esta cuenta no tiene acceso a la bandeja.");
      const options = await tx.store.findMany({
        where: global ? {} : { id: { in: stores } },
        select: { id: true, slug: true, name: true }, orderBy: { name: "asc" },
      });
      const selected = options.find(option => option.slug === storeSlug);
      if (storeSlug !== undefined && !selected) throw new BadRequestException("Elige una tienda disponible.");
      const scope = selected ? { storeId: selected.id } : global ? {} : { storeId: { in: stores } };
      const groups = await tx.supplierCatalogRequest.groupBy({
        by: ["status"], where: { ...scope, status: { in: queueStatus.options } }, _count: true,
      });
      const counts: CatalogAdminQueue["counts"] = { submitted: 0, approved: 0, declined: 0, published: 0 };
      for (const group of groups) counts[queueStatus.parse(group.status)] = group._count;
      const rows = await tx.supplierCatalogRequest.findMany({
        where: { ...scope, status: status.data },
        include: { store: { select: { name: true } }, photo: { select: { id: true } } },
        orderBy: [{ submittedAt: "desc" }, { id: "desc" }], skip: (Number(pageInput) - 1) * 20, take: 21,
      });
      return {
        stores: options.map(({ slug, name }) => ({ slug, name })), counts, hasMore: rows.length > 20,
        requests: rows.slice(0, 20).map(row => ({
          ...summarizeCatalogRequest(row), storeName: row.store.name, sku: (row.previous as Baseline | null)?.sku ?? null,
        })),
      };
    }, { isolationLevel: "RepeatableRead" });
  }

  async photo(customer: CustomerProfile, id: string) {
    checkId(id);
    const db = await supplierDemoDatabase(this.db);
    const access = await authorization(db, customer);
    const photo = await db.productPhoto.findFirst({
      where: { id, request: { OR: [{ status: { in: queueStatus.options } }, { status: "applied", submittedAt: { not: null } }],
        ...(readsCatalog(access) ? {} : { storeId: { in: inboxStores(access) } }) } },
      select: { thumbnail: true },
    });
    if (!photo) throw new NotFoundException("Foto no encontrada.");
    return photo.thumbnail;
  }

  async detail(customer: CustomerProfile, id: string): Promise<CatalogAdminDetail> {
    checkId(id);
    const db = await supplierDemoDatabase(this.db);
    return db.$transaction(async tx => {
      const access = await authorization(tx, customer);
      const row = await tx.supplierCatalogRequest.findUnique({
        where: { id, OR: [{ status: { in: queueStatus.options } }, { status: "applied", submittedAt: { not: null } }],
          ...(readsCatalog(access) ? {} : { storeId: { in: inboxStores(access) } }) },
        include: { store: { select: { name: true } }, customer: { select: { name: true } }, photo: { select: { id: true } } },
      });
      if (!row) throw new NotFoundException("Solicitud no encontrada.");
      const actorIds = [row.reviewedBy, row.publishedBy].flatMap(id => id && z.uuid().safeParse(id).success ? [id] : []);
      const actors = actorIds.length
        ? await tx.customer.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } }) : [];
      const names = new Map(actors.map(actor => [actor.id, actor.name]));
      const original = row.previous as Baseline | null;
      const baselineChanged = original && (row.status === "submitted" || row.status === "approved")
        ? await this.changedBaseline(tx, row.storeId, original, row.kind === "SOL-04")
        : false;
      return {
        ...catalogRequestDetail(row, false), storeName: row.store.name, submittedBy: row.customer.name,
        ownRequest: row.customerId === customer.id,
        canReview: row.customerId !== customer.id && actsOnCatalog(access, "review", row.storeId),
        canPublish: row.customerId !== customer.id && actsOnCatalog(access, "publish", row.storeId),
        reviewedByName: row.reviewedBy ? names.get(row.reviewedBy) ?? "Administración local" : null,
        publishedByName: row.publishedBy ? names.get(row.publishedBy) ?? "Administración local" : null,
        baselineChanged,
      };
    }, { isolationLevel: "RepeatableRead" });
  }

  private async changedBaseline(tx: Pick<DB, "$queryRaw">, storeId: string, original: Baseline, checkStock: boolean) {
    const current = await readBaseline(tx, storeId, original.sku);
    return !current || current.versionId !== original.versionId || (checkStock && current.onHand !== original.onHand);
  }

  async decide(customer: CustomerProfile, id: string, body: unknown) {
    checkId(id);
    const input = decisions.safeParse(body);
    if (!input.success) throw new BadRequestException("Indica una decisión válida y un motivo si rechazas.");
    const { action, reason } = input.data;
    const db = await supplierDemoDatabase(this.db);
    return db.$transaction(async tx => {
      await lockInternalAccess(tx, customer.id);
      await lockSupplierAccount(tx, customer.id);
      const access = await authorization(tx, customer);
      const capability = action === "publish" ? "publish" : "review";
      const global = access.internal ? hasPermission(access.internal, `catalog.${capability}`) : access.creator;
      const storeIds = access.internal ? [] : access.grants.filter(grant => grant.capability === capability || grant.capability === "owner").map(grant => grant.storeId);
      const request = await tx.supplierCatalogRequest.findUnique({
        where: { id, status: { notIn: ["draft", "applied"] }, ...(global ? {} : { storeId: { in: storeIds } }) },
        select: { customerId: true, storeId: true, store: { select: { slug: true } } },
      });
      if (!request) throw new ForbiddenException("Tu cuenta no tiene permiso para realizar esta acción.");
      if (request.customerId === customer.id) throw new ForbiddenException("Otra persona debe decidir sobre tu solicitud.");
      await lockStoreCheckout(tx, request.store.slug);
      if (await decideCatalog(tx, id, action, customer.id, reason || undefined)) {
        await audit(tx, { actorId: customer.id, storeId: request.storeId, action, subjectId: id, details: { reason: reason || null } });
      }
      return { saved: true };
    });
  }

  async storeProfile(customer: CustomerProfile) {
    return readStoreProfile(await supplierDemoDatabase(this.db), customer);
  }

  async profileImage(customer: CustomerProfile, id: string) {
    return readProfileImage(await supplierDemoDatabase(this.db), customer, id);
  }

  async updateStoreProfile(customer: CustomerProfile, input: unknown, photo?: PhotoFile, logo?: PhotoFile) {
    return saveStoreProfile(await supplierDemoDatabase(this.db), customer, input, photo, logo);
  }

  async permissions(customer: CustomerProfile) {
    return readTeam(await supplierDemoDatabase(this.db), customer);
  }

  async verify(customer: CustomerProfile, body: unknown) {
    return checkAccount(await supplierDemoDatabase(this.db), customer, body);
  }

  async changePermission(customer: CustomerProfile, body: unknown) {
    return manageTeam(await supplierDemoDatabase(this.db), customer, body);
  }

  async applyDirect(customer: CustomerProfile, slug: string, body: unknown, file?: PhotoFile) {
    const input = changes.safeParse(body);
    if (!input.success) throw new BadRequestException("Revisa los datos del producto.");
    const data = input.data;
    const denied = new ForbiddenException("No tienes permiso para aplicar este cambio. Vuelve a abrir el producto.");
    const replacement = "change" in data && data.photo === "replace";
    if (replacement !== Boolean(file) || ("change" in data &&
      ((replacement && data.change.kind !== "SOL-02") || (data.crop && !file)))) {
      throw new BadRequestException("Revisa la foto del producto.");
    }
    const db = await supplierDemoDatabase(this.db);
    let image: Awaited<ReturnType<typeof preparePhoto>> | undefined;
    if (file && "change" in data) {
      const store = await db.store.findUnique({ where: { slug, isPublished: true }, select: { id: true } });
      if (!store || !allowed(await authorization(db, customer), "edit_details", store.id)) throw denied;
      image = await preparePhoto(file.buffer, "product", data.crop);
    }
    return db.$transaction(async tx => {
      await lockSupplierAccount(tx, customer.id);
      const access = await authorization(tx, customer);
      const store = await tx.store.findUnique({ where: { slug, isPublished: true }, select: { id: true } });
      if (!store) throw new NotFoundException("Tienda no encontrada.");
      const storeId = store.id;
      const draft = "draftId" in data ? await tx.supplierCatalogRequest.findUnique({
        include: { photo: { select: { id: true } } },
        where: { id: data.draftId, storeId, customerId: customer.id, revision: data.revision,
          status: { in: ["draft", "submitted"] } },
      }) : null;
      if ("draftId" in data && !draft) throw new ConflictException("El borrador cambió o ya fue procesado.");
      const kind = draft?.kind ?? ("change" in data ? data.change.kind : "");
      if (!Object.hasOwn(capabilities, kind)) throw denied;
      const capability = capabilities[kind as CatalogRequestKind];
      if (!allowed(access, capability, storeId)) throw denied;

      await lockStoreCheckout(tx, slug);
      let change: z.infer<typeof directSchema>;
      let previous: Baseline | null;
      if ("change" in data) {
        if (data.change.kind === "SOL-01") throw new BadRequestException("Completa la ficha del producto nuevo.");
        change = data.change;
        previous = await readBaseline(tx, storeId, data.sku);
        if (!previous || data.versionId !== previous.versionId || (kind === "SOL-04" && data.onHand !== previous.onHand)) {
          throw new ConflictException("El producto cambió. Vuelve a cargarlo antes de guardar.");
        }
      } else {
        // A reviewer might have acted between loading the draft and taking the store lock.
        if (!draft || !await tx.supplierCatalogRequest.findUnique({
          where: { id: draft.id, revision: draft.revision, status: draft.status }, select: { id: true },
        })) throw new ConflictException("El cambio ya fue procesado.");
        const { reason: _reason, ...values } = draft.proposal as Record<string, string>;
        const parsed = directSchema.safeParse({ kind, values });
        if (!parsed.success) throw new BadRequestException("Revisa la ficha, el precio y los datos de envío.");
        change = parsed.data;
        previous = draft.previous as Baseline | null;
      }
      const now = await databaseTime(tx);
      let photoId = draft?.photo?.id;
      if (image && previous) {
        const requestId = randomUUID();
        photoId = randomUUID();
        // Record the published photo without putting a direct edit in the review queue.
        await tx.$executeRaw`
          INSERT INTO public.supplier_catalog_requests
            (id, customer_id, store_id, product_id, kind, previous, proposal, status, published_at, published_by, updated_at)
          VALUES (${requestId}::uuid, ${customer.id}::uuid, ${storeId}::uuid, ${previous.productId}::uuid, 'SOL-02',
            ${JSON.stringify(previous)}::jsonb, ${JSON.stringify(change.values)}::jsonb, 'applied', ${now}, ${customer.id}, ${now})
        `;
        await tx.productPhoto.create({ data: { id: photoId, requestId, ...image }, select: { id: true } });
      }
      const productId = await publish(tx, storeId, change, previous, now, photoId);
      const sku = change.kind === "SOL-01" ? change.values.sku : previous!.sku;
      if (draft) await tx.supplierCatalogRequest.update({
        where: { id: draft.id }, data: { status: "applied", publishedAt: now, publishedBy: customer.id },
      });
      await audit(tx, { actorId: customer.id, storeId, action: capability, subjectId: productId,
        details: { sku, draftId: draft?.id ?? null, previous, values: change.values, photoId } });
      return { sku, retired: kind === "SOL-13" };
    });
  }

  async directProduct(customer: CustomerProfile, slug: string, sku: string) {
    const db = await supplierDemoDatabase(this.db);
    const { product } = await db.$transaction(tx => this.editableProduct(tx, customer, slug, sku), { isolationLevel: "RepeatableRead" });
    return { sku: product.sku, name: product.name, description: product.description, versionId: product.versionId };
  }

  private async editableProduct(
    tx: Reader & Pick<DB, "store" | "$queryRaw">, customer: CustomerProfile, slug: string, sku: string,
  ) {
    const store = await tx.store.findUnique({ where: { slug, isPublished: true }, select: { id: true } });
    if (!store || !allowed(await authorization(tx, customer), "edit_copy", store.id)) {
      throw new ForbiddenException("Esta cuenta no puede editar la ficha de esta tienda.");
    }
    const product = await readBaseline(tx, store.id, sku);
    if (!product) throw new NotFoundException("Producto publicado no encontrado.");
    return { storeId: store.id, product };
  }

  async editProduct(customer: CustomerProfile, slug: string, sku: string, body: unknown) {
    const parsed = copyChange.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Revisa el nombre y la descripción.");
    const { versionId, name, description } = parsed.data;
    const db = await supplierDemoDatabase(this.db);
    return db.$transaction(async tx => {
      await lockSupplierAccount(tx, customer.id);
      await lockStoreCheckout(tx, slug);
      const { storeId, product } = await this.editableProduct(tx, customer, slug, sku);
      if (product.name === name && product.description === description) return { saved: true };
      if (product.versionId !== versionId) throw new ConflictException("La ficha cambió. Vuelve a cargarla antes de guardar.");
      const published = await replaceCatalogVersion(tx, versionId, { name, description }, await databaseTime(tx));
      await audit(tx, { actorId: customer.id, storeId, action: "edit_copy", subjectId: product.productId, details: {
        sku, previousVersionId: versionId, nextVersionId: published.id,
        previousName: product.name, previousDescription: product.description, name, description,
      } });
      return { saved: true };
    });
  }
}

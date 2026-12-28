import type { CatalogProductBaseline, CatalogRequest, CatalogRequestKind, CatalogRequestSummary } from "@ccraices/shared/supplier-catalog";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { preparePhoto, type PhotoFile } from "../uploads/photo";
import { CatalogDatabase } from "../catalog/catalog.database";
import { databaseTime } from "../orders/order-state";
import { createCategory, resolveCategory } from "./product-categories";
import { proposalSchema, saveCatalogRequestSchema } from "./catalog-request-input";
import { lockSupplierAccount, supplierDemoDatabase } from "./supplier-access";

type Client = NonNullable<CatalogDatabase["client"]>;
type Tx = Pick<Client, "$queryRaw" | "supplierMembership" | "supplierCatalogRequest">;
type RequestRow = NonNullable<Awaited<ReturnType<Client["supplierCatalogRequest"]["findFirst"]>>> & { photo?: { id: string } | null };
export type Baseline = CatalogProductBaseline & { productId: string; versionId: string };

export async function readBaseline(db: Pick<Client, "$queryRaw">, storeId: string, sku: string) {
  const [product] = await db.$queryRaw<Baseline[]>`
    SELECT sku, name, category, description, price_cop AS "priceCop", available_stock AS "availableStock",
      on_hand AS "onHand", product_id AS "productId", product_version_id AS "versionId", image_key AS "imageKey"
    FROM public.supplier_product_baseline WHERE store_id = ${storeId}::uuid AND sku = ${sku}
  `;
  return product;
}

async function membership(db: Tx, customerId: string) {
  const active = await db.supplierMembership.findFirst({
    where: { customerId, revokedAt: null, acceptedAt: { not: null } },
    select: { permissions: true, storeId: true, store: { select: { slug: true, name: true, isPublished: true } } },
  });
  if (!active) throw new ForbiddenException("Esta cuenta no tiene acceso a una tienda como proveedor.");
  const has = (key: string) => active.permissions.includes("owner") || active.permissions.includes(key);
  return { ...active, requests: has("requests"), orders: has("orders"), createProduct: has("create_product") };
}

function scope(access: Awaited<ReturnType<typeof membership>>, customerId: string) {
  const { storeId, requests, createProduct } = access;
  if (!requests && !createProduct) throw new ForbiddenException("Tu perfil no tiene acceso a solicitudes.");
  if (!requests) return { storeId, customerId, kind: "SOL-01" };
  return { storeId, OR: [{ customerId }, { status: { not: "draft" as const } }] };
}

export function summarizeCatalogRequest(row: RequestRow): CatalogRequestSummary {
  const proposal = row.proposal as Record<string, string>;
  const previous = row.previous as Baseline | null;
  return { id: row.id, photoId: row.photo?.id, kind: row.kind as CatalogRequestKind, status: row.status === "applied" ? "published" : row.status,
    subject: proposal.name || previous?.name || proposal.sku || "Producto nuevo", updatedAt: row.updatedAt.toISOString() };
}

export function catalogRequestDetail(row: RequestRow, editable: boolean): CatalogRequest {
  return {
    ...summarizeCatalogRequest(row), previous: row.previous as Baseline | null, proposal: row.proposal as Record<string, string>,
    revision: row.revision, decision: row.decision, submittedAt: row.submittedAt?.toISOString() ?? null,
    reviewedAt: row.reviewedAt?.toISOString() ?? null, publishedAt: row.publishedAt?.toISOString() ?? null, editable,
  };
}

function validateId(value: string) {
  if (!z.uuidv4().safeParse(value).success) throw new NotFoundException("Solicitud no encontrada.");
}

@Injectable()
export class SupplierCatalogService {
  constructor(private readonly database: CatalogDatabase) {}

  async store(customerId: string) {
    const db = await supplierDemoDatabase(this.database.client);
    const active = await membership(db, customerId);
    return { storeSlug: active.store.slug, storeName: active.store.name, storePublished: active.store.isPublished,
      requests: active.requests, orders: active.orders, createProduct: active.createProduct };
  }

  async categories(customerId: string) {
    const db = await supplierDemoDatabase(this.database.client);
    const { storeId } = await membership(db, customerId);
    const categories = await db.productCategory.findMany({ where: { storeId }, select: { name: true } });
    return categories.map(c => c.name).sort((a, b) => a.localeCompare(b, "es"));
  }

  async addCategory(customerId: string, body: unknown) {
    const db = await supplierDemoDatabase(this.database.client);
    return db.$transaction(async tx => {
      await lockSupplierAccount(tx, customerId);
      const { storeId, requests, createProduct, permissions } = await membership(tx, customerId);
      if (!requests && !createProduct && !permissions.includes("edit_details")) {
        throw new ForbiddenException("Tu perfil no permite crear categorías.");
      }
      return createCategory(tx, storeId, body);
    });
  }

  async product(customerId: string, sku: string) {
    const db = await supplierDemoDatabase(this.database.client);
    const { storeId } = await membership(db, customerId);
    const product = await readBaseline(db, storeId, sku);
    if (!product) throw new NotFoundException("Producto no encontrado.");
    return product;
  }

  async list(customerId: string, page: string, status?: string) {
    const filter = z.enum(["draft", "submitted", "approved", "declined", "published"]).optional().safeParse(status);
    if (!filter.success) throw new BadRequestException("Estado inválido.");
    if (!/^[1-9]\d{0,3}$/.test(page)) throw new BadRequestException("Página inválida.");
    const db = await supplierDemoDatabase(this.database.client);
    const access = await membership(db, customerId);
    const rows = await db.supplierCatalogRequest.findMany({
      where: { ...scope(access, customerId), status: filter.data ?? { not: "applied" } }, orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 21, skip: (Number(page) - 1) * 20,
    });
    return { requests: rows.slice(0, 20).map(summarizeCatalogRequest), hasMore: rows.length > 20 };
  }

  async detail(customerId: string, id: string): Promise<CatalogRequest> {
    validateId(id);
    const db = await supplierDemoDatabase(this.database.client);
    const access = await membership(db, customerId);
    const row = await db.supplierCatalogRequest.findUnique({
      where: { id, ...scope(access, customerId), status: { not: "applied" } }, include: { photo: { select: { id: true } } },
    });
    if (!row) throw new NotFoundException("Solicitud no encontrada.");
    return { ...catalogRequestDetail(row, row.status === "draft" && row.customerId === customerId), ownRequest: row.customerId === customerId };
  }

  async photo(customerId: string, id: string) {
    validateId(id);
    const db = await supplierDemoDatabase(this.database.client);
    const access = await membership(db, customerId);
    const photo = await db.productPhoto.findFirst({
      where: { id, request: { ...scope(access, customerId), status: { not: "applied" } } },
      select: { thumbnail: true },
    });
    if (!photo) throw new NotFoundException("Foto no encontrada.");
    return photo.thumbnail;
  }

  async save(customerId: string, body: unknown, file?: PhotoFile) {
    const result = saveCatalogRequestSchema.safeParse(body);
    if (!result.success) throw new BadRequestException("Revisa los campos de la propuesta.");
    const { id, revision, sku, photo, crop, proposal: { kind, values } } = result.data;
    if ((photo === "replace") !== !!file || (!["SOL-01", "SOL-02"].includes(kind) && photo !== "keep") || (crop && !file)) {
      throw new BadRequestException("Revisa la foto del producto.");
    }
    if ((kind === "SOL-01") === Boolean(sku)) throw new BadRequestException("Revisa el producto asociado.");
    const db = await supplierDemoDatabase(this.database.client);
    if (file) {
      const access = await membership(db, customerId);
      if (!access.requests && !(access.createProduct && kind === "SOL-01")) throw new ForbiddenException("No puedes crear esta solicitud.");
    }
    const image = file ? await preparePhoto(file.buffer, "product", crop) : null;
    await db.$transaction(async tx => {
      await lockSupplierAccount(tx, customerId);
      const { storeId, requests, createProduct } = await membership(tx, customerId);
      if (!requests && !(createProduct && kind === "SOL-01")) throw new ForbiddenException("No puedes crear esta solicitud.");
      if (values.category) values.category = (await resolveCategory(tx, storeId, values.category)).name;
      const baseline = sku ? await readBaseline(tx, storeId, sku) : null;
      if (sku && !baseline) throw new NotFoundException("Producto no encontrado.");
      const current = await tx.supplierCatalogRequest.findUnique({
        where: { id, customerId, storeId }, select: { kind: true, productId: true, status: true, revision: true, previous: true },
      });
      if (current) {
        if (current.status !== "draft" || current.kind !== kind || current.productId !== (baseline?.productId ?? null)) {
          throw new ConflictException("Este borrador cambió. Abre la solicitud de nuevo.");
        }
        if (current.revision !== revision) throw new ConflictException("Este borrador cambió. Abre la solicitud de nuevo.");
        if (baseline) {
          const original = current.previous as Baseline | null;
          if (!original || original.versionId !== baseline.versionId || (kind === "SOL-04" && original.onHand !== baseline.onHand)) {
            throw new ConflictException("Los datos vigentes cambiaron. Crea una propuesta nueva con los valores actualizados.");
          }
        }
        await tx.supplierCatalogRequest.update({
          where: { id }, data: { proposal: values, revision: { increment: 1 } },
        });
      } else {
        if (revision !== 0) throw new ConflictException("El borrador ya no está disponible.");
        const previous = baseline ? JSON.stringify(baseline) : null;
        const insert = await tx.$executeRaw`
          INSERT INTO public.supplier_catalog_requests (id, customer_id, store_id, product_id, kind, previous, proposal, updated_at)
          VALUES (${id}::uuid, ${customerId}::uuid, ${storeId}::uuid, ${baseline?.productId ?? null}::uuid,
            ${kind}, ${previous}::jsonb, ${JSON.stringify(values)}::jsonb, statement_timestamp())
          ON CONFLICT (id) DO NOTHING
        `;
        if (!insert) throw new ConflictException("Abre la solicitud para consultar la versión guardada.");
      }
      if (image) {
        const data = { id: randomUUID(), ...image };
        await tx.productPhoto.upsert({ where: { requestId: id }, create: { requestId: id, ...data }, update: data });
      } else if (photo === "restore") {
        await tx.productPhoto.deleteMany({ where: { requestId: id } });
      }
    });
    return { id };
  }

  async submit(customerId: string, id: string, body: unknown) {
    validateId(id);
    const input = z.strictObject({ revision: z.int().positive() }).safeParse(body);
    if (!input.success) throw new BadRequestException("Revisa los datos de la solicitud antes de enviarla.");
    const db = await supplierDemoDatabase(this.database.client);
    await db.$transaction(async tx => {
      await lockSupplierAccount(tx, customerId);
      const { storeId, requests, store } = await membership(tx, customerId);
      if (!requests) throw new ForbiddenException("No puedes enviar solicitudes.");
      if (!store.isPublished) throw new ConflictException("Puedes preparar productos mientras la tienda está en borrador.");
      const row = await tx.supplierCatalogRequest.findUnique({ where: { id, storeId, customerId } });
      if (!row) throw new NotFoundException("Solicitud no encontrada.");
      if (row.revision !== input.data.revision) throw new ConflictException("El borrador cambió. Vuelve a revisar la propuesta.");
      if (row.status === "applied") throw new ConflictException("Ya se aplicó este cambio.");
      if (row.submittedAt) return;
      const proposal = proposalSchema.safeParse({ kind: row.kind, values: row.proposal });
      if (!proposal.success) {
        const field = proposal.error.issues[0].path[1];
        const error = typeof field === "string"
          ? "Revisa los campos incompletos o con un formato inválido."
          : "Revisa los datos de la propuesta. El peso con empaque debe ser igual o mayor que el peso del producto.";
        throw new BadRequestException(error);
      }
      if ("category" in proposal.data.values) await resolveCategory(tx, storeId, proposal.data.values.category);
      const previous = row.previous as Baseline | null;
      if (previous) {
        const product = await readBaseline(tx, storeId, previous.sku);
        if (!product || product.versionId !== previous.versionId || (row.kind === "SOL-04" && product.onHand !== previous.onHand)) {
          throw new ConflictException("Los datos vigentes cambiaron. Crea una propuesta nueva.");
        }
      }
      await tx.supplierCatalogRequest.update({
        where: { id }, data: { status: "submitted", submittedAt: await databaseTime(tx) },
      });
    });
    return { id };
  }
}

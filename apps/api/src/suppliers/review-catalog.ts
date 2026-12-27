import { userInfo } from "node:os";
import type { createPrismaClient } from "@ccraices/database/client";
import { ConflictException } from "@nestjs/common";
import { z } from "zod";
import { databaseTime, lockStoreCheckout } from "../orders/order-state";
import { directSchema, proposalSchema } from "./catalog-request-input";
import { resolveCategory } from "./product-categories";
import { readBaseline, type Baseline } from "./supplier-catalog.service";

type DB = ReturnType<typeof createPrismaClient>;
type Tx = Pick<DB, "$queryRaw" | "product" | "productVersion" | "inventory">;
type Proposal = z.infer<typeof directSchema> | z.infer<typeof proposalSchema>;

export type CatalogDecision = "approve" | "decline" | "publish";

export async function publish(tx: Tx, storeId: string, proposal: Proposal, previous: Baseline | null, now: Date, photoId?: string) {
  if (proposal.kind === "SOL-01") {
    const category = await resolveCategory(tx, storeId, proposal.values.category);
    const { sku, name, description, priceCop, onHand, weightKg, packedWeightKg,
      lengthCm, widthCm, heightCm, leadTime, variants } = proposal.values;
    if (await tx.product.findUnique({ where: { sku }, select: { id: true } })) {
      throw new ConflictException("El SKU ya está asignado. Elige otro SKU.");
    }
    const product = await tx.product.create({ data: {
      sku, storeId,
      inventory: { create: { onHand: Number(onHand) } },
      versions: { create: {
        version: 1, status: "PUBLISHED", publishedAt: now, name, category: category.name, categoryId: category.id,
        imageKey: photoId ? "media/productos/" + photoId : null,
        description, priceCop, weightKg, packedWeightKg,
        packedLengthCm: lengthCm, packedWidthCm: widthCm, packedHeightCm: heightCm, leadTime,
        variants: { create: variants.split(",").map((label, index) => ({ label: label.trim(), position: index + 1 })) },
      } },
    } });
    return product.id;
  }
  if (!previous) throw new ConflictException("Falta la versión original.");
  const current = await readBaseline(tx, storeId, previous.sku);
  if (!current || current.versionId !== previous.versionId) throw new ConflictException("La versión publicada cambió. Vuelve a cargar los datos.");
  if (proposal.kind === "SOL-04") {
    if (previous.onHand !== current.onHand) throw new ConflictException("El inventario registrado cambió. Vuelve a cargar los datos.");
    const onHand = Number(proposal.values.onHand);
    if (onHand < current.onHand - current.availableStock) {
      throw new ConflictException("La existencia propuesta es menor que las unidades comprometidas.");
    }
    await tx.inventory.upsert({
      where: { productId: current.productId }, update: { onHand }, create: { productId: current.productId, onHand },
    });
    return current.productId;
  }
  if (proposal.kind === "SOL-13") {
    await tx.productVersion.update({ where: { id: current.versionId }, data: { status: "ARCHIVED" } });
    return current.productId;
  }
  if (proposal.kind === "SOL-02") {
    const category = await resolveCategory(tx, storeId, proposal.values.category);
    await replaceCatalogVersion(tx, current.versionId, {
      category: category.name, categoryId: category.id,
      ...(photoId ? { imageKey: "media/productos/" + photoId } : {}),
      ...("name" in proposal.values ? { name: proposal.values.name, description: proposal.values.description } : {}),
    }, now);
  } else {
    await replaceCatalogVersion(tx, current.versionId, { priceCop: proposal.values.priceCop }, now);
  }
  return current.productId;
}

export async function replaceCatalogVersion(tx: Tx, versionId: string, changes: {
  name?: string; category?: string; categoryId?: string; description?: string; priceCop?: string; imageKey?: string;
}, now: Date) {
  const version = await tx.productVersion.findUniqueOrThrow({
    where: { id: versionId }, include: { variants: { orderBy: { position: "asc" } } },
  });
  await tx.productVersion.update({ where: { id: version.id }, data: { status: "ARCHIVED" } });
  const latest = await tx.productVersion.aggregate({ where: { productId: version.productId }, _max: { version: true } });
  const { name, description, category, categoryId, displayColor, leadTime, imageKey, priceCop, weightKg, packedWeightKg,
    packedLengthCm, packedWidthCm, packedHeightCm, weightSource, weightVerifiedAt, variants } = version;
  return tx.productVersion.create({ data: {
    productId: version.productId, version: (latest._max.version ?? version.version) + 1, status: "PUBLISHED", publishedAt: now,
    name, description, category, categoryId, displayColor, leadTime, imageKey, priceCop, weightKg, packedWeightKg,
    packedLengthCm, packedWidthCm, packedHeightCm, weightSource, weightVerifiedAt, ...changes,
    variants: { create: variants.map(({ position, label, color }) => ({ position, label, color })) },
  }, select: { id: true } });
}

export async function decideCatalog(
  tx: Tx & Pick<DB, "supplierCatalogRequest">, id: string, action: CatalogDecision, actor: string, decision?: string,
) {
  const request = await tx.supplierCatalogRequest.findUniqueOrThrow({ where: { id }, include: { photo: { select: { id: true } } } });
  const now = await databaseTime(tx);
  if (action === "publish") {
    if (request.status === "published") return false;
    if (request.status !== "approved") throw new ConflictException("Primero aprueba la solicitud.");
    const proposal = proposalSchema.parse({ kind: request.kind, values: request.proposal });
    await publish(tx, request.storeId, proposal, request.previous as Baseline | null, now, request.photo?.id);
    await tx.supplierCatalogRequest.update({ where: { id }, data: { status: "published", publishedAt: now, publishedBy: actor } });
    return true;
  }
  if (request.status !== "submitted") throw new ConflictException("Esta solicitud ya tiene una decisión.");
  await tx.supplierCatalogRequest.update({ where: { id }, data: {
    status: action === "approve" ? "approved" : "declined", decision, reviewedAt: now, reviewedBy: actor,
  } });
  return true;
}

export async function reviewCatalog(db: DB, args: string[]) {
  const [action, id, notes] = args;
  if (!action) {
    const queue = await db.supplierCatalogRequest.findMany({
      where: { status: { in: ["submitted", "approved"] } }, orderBy: [{ submittedAt: "asc" }, { id: "asc" }], take: 100,
      select: { id: true, kind: true, status: true, submittedAt: true, store: { select: { slug: true } } },
    });
    console.log(JSON.stringify(queue, null, 2));
    return;
  }
  if (!id || !z.uuidv4().safeParse(id).success) throw new Error("Indica el radicado de la solicitud.");
  const row = await db.supplierCatalogRequest.findUnique({ where: { id }, include: { store: { select: { slug: true } } } });
  if (!row || row.status === "draft" || row.status === "applied") throw new Error("No se encontró una solicitud radicada.");
  if (action === "show") {
    console.log(JSON.stringify(row, null, 2));
    return;
  }
  if (action !== "approve" && action !== "decline" && action !== "publish") {
    throw new Error("Usa show, approve, decline o publish.");
  }
  const decision = z.string().trim().min(3).max(500).safeParse(notes);
  if ((action === "decline" || notes !== undefined) && !decision.success) throw new Error("Indica un motivo de 3 a 500 caracteres.");
  const actor = userInfo().username.slice(0, 160);
  await db.$transaction(async tx => {
    await lockStoreCheckout(tx, row.store.slug);
    await decideCatalog(tx, id, action, actor, decision.data);
  });
  console.log("Operación registrada para " + id + ".");
}

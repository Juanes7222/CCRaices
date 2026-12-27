import { randomUUID } from "node:crypto";
import type { createPrismaClient } from "@ccraices/database/client";
import type { CustomerProfile } from "@ccraices/shared/customers";
import type { StoreProfileSettings } from "@ccraices/shared/suppliers";
import { BadRequestException, ConflictException } from "@nestjs/common";
import sharp from "sharp";
import { z } from "zod";
import { lockSupplierAccount } from "./supplier-access";
import { requireStoreManager } from "./team";

type DB = ReturnType<typeof createPrismaClient>;
type Upload = { buffer: Buffer };
export const maxPhotoBytes = 4 * 1024 * 1024;
const maxStoredBytes = 2 * 1024 * 1024;

const line = (max: number) => z.string().trim().max(max).regex(/^[^\p{Cc}]*$/u);
const text = (max: number) => z.string().trim().max(max).regex(/^[^\u0000]*$/u);
const fields = z.strictObject({
  revision: z.int().positive(),
  slug: z.string().min(1).max(64),
  name: line(160).min(2),
  category: line(100).min(2),
  description: text(500),
  storyTitle: line(160),
  storyText: text(2000),
  photo: z.enum(["keep", "replace", "restore"]),
});

async function preparePhoto({ buffer }: Upload) {
  if (!buffer.length || buffer.length > maxPhotoBytes) throw new BadRequestException("La foto puede pesar hasta 4 MB.");
  try {
    const photo = sharp(buffer, { limitInputPixels: 24_000_000, failOn: "warning" });
    const { format, pages } = await photo.metadata();
    if (!format || !["jpeg", "png", "webp"].includes(format) || (pages ?? 1) > 1) throw new Error();
    const content = await photo.rotate().resize({ width: 1600, height: 1200, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 }).toBuffer();
    if (content.length > maxStoredBytes) throw new Error();
    return content;
  } catch {
    throw new BadRequestException("Selecciona una foto JPG, PNG o WebP válida de hasta 24 megapíxeles.");
  }
}

export function readStoreProfile(db: DB, actor: CustomerProfile): Promise<StoreProfileSettings> {
  return db.$transaction(async tx => {
    const { storeId } = await requireStoreManager(tx, actor);
    const { profileRevision, profilePhoto, facadeImageKey, ...fields } = await tx.store.findUniqueOrThrow({
      where: { id: storeId },
      select: {
        name: true, slug: true, unitNumber: true, category: true, description: true, storyTitle: true,
        storyText: true, facadeImageKey: true, profileRevision: true, profilePhoto: { select: { id: true } },
      },
    });
    return {
      ...fields, revision: profileRevision, customPhoto: !!profilePhoto,
      originalImage: facadeImageKey, image: profilePhoto ? "media/tiendas/" + profilePhoto.id : facadeImageKey,
    };
  }, { isolationLevel: "RepeatableRead" });
}

export async function saveStoreProfile(db: DB, actor: CustomerProfile, input: unknown, file?: Upload) {
  let payload: unknown;
  try {
    payload = typeof input === "string" ? JSON.parse(input) : null;
  } catch {
    throw new BadRequestException("Revisa los datos del negocio.");
  }
  const parsed = fields.safeParse(payload);
  if (!parsed.success) throw new BadRequestException("Revisa los campos y sus límites de caracteres.");
  const { revision, slug, photo, ...profile } = parsed.data;
  if ((photo === "replace") !== Boolean(file)) throw new BadRequestException("Selecciona una foto válida.");
  await requireStoreManager(db, actor);
  const content = file ? await preparePhoto(file) : undefined;

  return db.$transaction(async tx => {
    await lockSupplierAccount(tx, actor.id);
    const { storeId } = await requireStoreManager(tx, actor);
    const updated = await tx.store.updateMany({
      where: { id: storeId, slug, profileRevision: revision },
      data: {
        ...profile, description: profile.description || null, storyTitle: profile.storyTitle || null,
        storyText: profile.storyText || null, profileRevision: { increment: 1 },
      },
    });
    if (!updated.count) throw new ConflictException("La configuración cambió. Recarga la página antes de guardar.");
    if (content) {
      const data = { id: randomUUID(), content: new Uint8Array(content) };
      await tx.storeProfilePhoto.upsert({ where: { storeId }, create: { storeId, ...data }, update: data });
    } else if (photo === "restore") {
      await tx.storeProfilePhoto.deleteMany({ where: { storeId } });
    }
    await tx.$executeRaw`
      INSERT INTO public.catalog_audit_events (id, actor_id, store_id, action, subject_id, details)
      VALUES (${randomUUID()}::uuid, ${actor.id}::uuid, ${storeId}::uuid, 'store_profile_change',
        ${storeId}::uuid, ${JSON.stringify({ revision: revision + 1, photo })}::jsonb)
    `;
    return { slug };
  });
}

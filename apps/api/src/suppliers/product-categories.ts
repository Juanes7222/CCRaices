import type { createPrismaClient } from "@ccraices/database/client";
import { BadRequestException } from "@nestjs/common";
import { z } from "zod";

type Reader = Pick<ReturnType<typeof createPrismaClient>, "$queryRaw">;

const input = z.strictObject({
  name: z.string().max(250).regex(/^[^\p{Cc}\p{Cf}]+$/u)
    .transform(value => value.normalize("NFC").trim().replace(/\s+/gu, " "))
    .pipe(z.string().min(2).max(100).regex(/[\p{L}\p{N}]/u)),
});

// Proposals and published versions keep a readable snapshot. Resolve it only
// against the active store, including when publishing a previously saved draft.
export async function resolveCategory(tx: Reader, storeId: string, name: string) {
  const [match] = await tx.$queryRaw<{ id: string; name: string }[]>`
    SELECT id, name FROM public.product_categories
    WHERE store_id = ${storeId}::uuid AND public.category_key(name) = public.category_key(${name})
  `;
  if (!match) throw new BadRequestException("Selecciona una categoría de tu tienda o crea una nueva.");
  return match;
}

export async function createCategory(tx: Reader, storeId: string, body: unknown) {
  const parsed = input.safeParse(body);
  if (!parsed.success) throw new BadRequestException("Usa de 2 a 100 caracteres e incluye una letra o un número.");
  const { name } = parsed.data;
  const inserted = await tx.$queryRaw<{ name: string }[]>`
    INSERT INTO public.product_categories (store_id, name) VALUES (${storeId}::uuid, ${name})
    ON CONFLICT DO NOTHING RETURNING name
  `;
  if (inserted.length) return { name, created: true };
  return { name: (await resolveCategory(tx, storeId, name)).name, created: false };
}

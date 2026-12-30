import type { PublicCatalog } from "@ccraices/shared/catalog";
import { Injectable, Logger, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { CatalogDatabase } from "./catalog.database";

@Injectable()
export class CatalogService {
  private readonly logger = new Logger(CatalogService.name);
  constructor(private readonly database: CatalogDatabase) {}

  async storePhoto(id: string) {
    const prisma = this.database.client;
    if (!prisma) throw new ServiceUnavailableException("Catálogo temporalmente no disponible.");
    const [photo] = await prisma.$queryRaw<{ content: Uint8Array }[]>`
      SELECT content FROM public.public_store_profile_photos WHERE id = ${id}::uuid
    `;
    if (!photo) throw new NotFoundException("Foto no encontrada.");
    return photo.content;
  }

  async productPhoto(id: string, small: boolean) {
    const prisma = this.database.client;
    if (!prisma) throw new ServiceUnavailableException("Catálogo temporalmente no disponible.");
    const [photo] = await prisma.$queryRaw<{ content: Uint8Array }[]>`
      SELECT CASE WHEN ${small} THEN thumbnail ELSE content END AS content
      FROM public.public_product_photos WHERE id = ${id}::uuid
    `;
    if (!photo) throw new NotFoundException("Foto no encontrada.");
    return photo.content;
  }

  async read(prisma: Pick<NonNullable<CatalogDatabase["client"]>, "$queryRaw"> | undefined = this.database.client): Promise<PublicCatalog> {
    if (!prisma) throw new ServiceUnavailableException("Catálogo temporalmente no disponible.");

    try {
      const [catalog] = await prisma.$queryRaw<PublicCatalog[]>`
        SELECT
          COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
              'id', s.slug,
              'unit', s.unit_number,
              'name', s.name,
              'category', s.category,
              'themeColor', s.theme_color,
              'coverColor', s.cover_color,
              'stampColor', s.stamp_color,
              'stamp', s.stamp,
              'focusX', s.focus_x,
              'focusY', s.focus_y,
              'logo', s.logo_key,
              'image', s.facade_image_key,
              'description', s.description,
              'story', s.story_title,
              'text', s.story_text
            ) ORDER BY s.unit_number)
            FROM public.public_store_projection AS s
          ), '[]'::jsonb) AS stores,
          COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
              'storeId', p.store_slug,
              'sku', p.sku,
              'name', p.name,
              'price', p.price_cop,
              'stock', p.available_stock,
              'weight', trim_scale(p.weight_kg)::text,
              'packedWeight', trim_scale(p.packed_weight_kg)::text,
              'variants', jsonb_path_query_array(p.variants, '$[*].label'),
              'category', p.category,
              'color', p.display_color,
              'leadTime', p.lead_time,
              'image', p.image_key,
              'description', p.description
            ) ORDER BY p.sku)
            FROM public.public_catalog_projection AS p
          ), '[]'::jsonb) AS products
      `;
      return catalog;
    } catch (error) {
      this.logger.error("No se pudo consultar el catálogo publicado.", error instanceof Error ? error.name : undefined);
      throw new ServiceUnavailableException("Catálogo temporalmente no disponible.");
    }
  }
}

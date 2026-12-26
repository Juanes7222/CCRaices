import { createPrismaClient } from "@ccraices/database/client";
import type { PublicCatalog } from "@ccraices/shared/catalog";
import { Injectable, Logger, ServiceUnavailableException, type OnApplicationShutdown } from "@nestjs/common";

@Injectable()
export class CatalogService implements OnApplicationShutdown {
  private readonly logger = new Logger(CatalogService.name);
  private readonly prisma = this.connect();

  private connect() {
    const url = process.env.CATALOG_DATABASE_URL ?? process.env.DATABASE_URL;
    return url ? createPrismaClient(url) : undefined;
  }

  async read(): Promise<PublicCatalog> {
    if (!this.prisma) throw new ServiceUnavailableException("Catálogo temporalmente no disponible.");

    try {
      const [catalog] = await this.prisma.$queryRaw<PublicCatalog[]>`
        SELECT
          COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
              'id', s.slug,
              'unit', s.unit_number,
              'name', s.name,
              'category', s.category,
              'themeColor', s.theme_color,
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

  async onApplicationShutdown() {
    await this.prisma?.$disconnect();
  }
}

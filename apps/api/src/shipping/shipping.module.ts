import { Body, Controller, Header, Logger, Module, Post, ServiceUnavailableException } from "@nestjs/common";
import { CatalogDatabase } from "../catalog/catalog.database";
import { CatalogModule } from "../catalog/catalog.module";
import { CatalogService } from "../catalog/catalog.service";
import { calculateQuote, parseRequest } from "./quote";

@Controller("shipping")
class ShippingController {
  private readonly logger = new Logger(ShippingController.name);

  constructor(private readonly catalog: CatalogService, private readonly database: CatalogDatabase) {}

  @Post("quote")
  @Header("Cache-Control", "no-store")
  async quote(@Body() body: unknown) {
    const request = parseRequest(body);
    const prisma = this.database.client;
    if (!prisma) throw new ServiceUnavailableException("Catálogo temporalmente no disponible.");
    const catalog = await this.catalog.read();
    const settings = await this.readShippingSettings(prisma);
    const quote = calculateQuote(request, catalog, settings.freightCop);
    try {
      // The demo role can insert a snapshot, but cannot read other customers' quotes.
      const rows = await prisma.$executeRaw`
        INSERT INTO public.shipping_quotes (id, store_slug, subtotal_cop, freight_cop, snapshot)
        SELECT ${quote.id}::uuid, ${quote.storeId}, ${quote.subtotalCop}, ${quote.freightCop}, ${JSON.stringify(quote)}::jsonb
        WHERE current_database() = 'ccraices_demo'
      `;
      if (rows === 1) return quote;
    } catch (error) {
      this.logger.error("No se pudo registrar el envío.", error instanceof Error ? error.name : undefined);
    }
    throw new ServiceUnavailableException("La cotización de demostración no está disponible.");
  }

  private async readShippingSettings(prisma: NonNullable<CatalogDatabase["client"]>) {
    try {
      const settings = await prisma.shippingSettings.findUnique({ where: { id: 1 }, select: { freightCop: true } });
      if (settings) return settings;
    } catch (error) {
      this.logger.error("No se pudo leer la tarifa de envío.", error instanceof Error ? error.name : undefined);
    }
    throw new ServiceUnavailableException("La tarifa de envío no está disponible.");
  }
}

@Module({ imports: [CatalogModule], controllers: [ShippingController] })
export class ShippingModule {}

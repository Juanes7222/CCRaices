import { Body, Controller, Header, HttpException, Logger, Module, Post, ServiceUnavailableException } from "@nestjs/common";
import { CatalogDatabase } from "../catalog/catalog.database";
import { CatalogModule } from "../catalog/catalog.module";
import { CatalogService } from "../catalog/catalog.service";
import { calculateQuote, parseRequest } from "./quote";
import { readFreight, saveQuote } from "./shipping-quotes";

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
    try {
      const quote = calculateQuote(request, catalog, await readFreight(prisma));
      await saveQuote(prisma, quote);
      return quote;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error("No se pudo registrar el envío.", error instanceof Error ? error.name : undefined);
    }
    throw new ServiceUnavailableException("La cotización de demostración no está disponible.");
  }
}

@Module({ imports: [CatalogModule], controllers: [ShippingController] })
export class ShippingModule {}

import { Controller, Get, Header, Module } from "@nestjs/common";
import { CatalogService } from "./catalog.service";
import { CatalogDatabase } from "./catalog.database";

@Controller("catalog")
class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  @Header("Cache-Control", "no-store")
  getCatalog() {
    return this.catalog.read();
  }
}

@Module({
  controllers: [CatalogController],
  providers: [CatalogService, CatalogDatabase],
  exports: [CatalogService, CatalogDatabase],
})
export class CatalogModule {}

import { Controller, Get, Header, Module, Param, ParseUUIDPipe, Query } from "@nestjs/common";
import { webpFile } from "../uploads/photo";
import { CatalogService } from "./catalog.service";
import { CatalogDatabase } from "./catalog.database";

@Controller("catalog")
class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get("store-photos/:id")
  @Header("X-Content-Type-Options", "nosniff")
  async storePhoto(@Param("id", new ParseUUIDPipe({ version: "4" })) id: string) {
    return webpFile(await this.catalog.storePhoto(id));
  }

  @Get("product-photos/:id")
  @Header("X-Content-Type-Options", "nosniff")
  async productPhoto(@Param("id", new ParseUUIDPipe({ version: "4" })) id: string, @Query("size") size?: string) {
    return webpFile(await this.catalog.productPhoto(id, size === "small"));
  }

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

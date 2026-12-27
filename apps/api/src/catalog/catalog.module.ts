import { Controller, Get, Header, Module, Param, ParseUUIDPipe, StreamableFile } from "@nestjs/common";
import { CatalogService } from "./catalog.service";
import { CatalogDatabase } from "./catalog.database";

@Controller("catalog")
class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get("store-photos/:id")
  async storePhoto(@Param("id", new ParseUUIDPipe({ version: "4" })) id: string) {
    const bytes = await this.catalog.storePhoto(id);
    return new StreamableFile(bytes, { type: "image/webp", length: bytes.byteLength });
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

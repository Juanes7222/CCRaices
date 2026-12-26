import { Controller, Get, Module } from "@nestjs/common";
import { ReadinessService } from "./readiness.service";
import { CatalogModule } from "./catalog/catalog.module";
import { ShippingModule } from "./shipping/shipping.module";

@Controller("health")
class HealthController {
  constructor(private readonly readinessService: ReadinessService) {}

  @Get()
  liveness() {
    return { status: "ok" };
  }

  @Get("ready")
  readiness() {
    return this.readinessService.check();
  }
}

@Module({ imports: [CatalogModule, ShippingModule], controllers: [HealthController], providers: [ReadinessService] })
export class AppModule {}

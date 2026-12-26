import { Controller, Get, Module } from "@nestjs/common";
import { ReadinessService } from "./readiness.service";
import { CatalogModule } from "./catalog/catalog.module";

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

@Module({ imports: [CatalogModule], controllers: [HealthController], providers: [ReadinessService] })
export class AppModule {}

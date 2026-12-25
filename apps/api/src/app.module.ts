import { Controller, Get, Module } from "@nestjs/common";
import { ReadinessService } from "./readiness.service";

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

@Module({ controllers: [HealthController], providers: [ReadinessService] })
export class AppModule {}

import { Controller, Get, Module } from "@nestjs/common";
import { ReadinessService } from "./readiness.service";
import { CatalogModule } from "./catalog/catalog.module";
import { ShippingModule } from "./shipping/shipping.module";
import { OrdersModule } from "./orders/orders.module";
import { CustomersModule } from "./customers/customers.module";
import { SupportModule } from "./support/support.module";
import { SuppliersModule } from "./suppliers/suppliers.module";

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

@Module({
  imports: [CatalogModule, ShippingModule, CustomersModule, OrdersModule, SupportModule, SuppliersModule],
  controllers: [HealthController],
  providers: [ReadinessService],
})
export class AppModule {}

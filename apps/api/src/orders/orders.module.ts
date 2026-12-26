import { Body, Controller, Get, Header, Module, Param, Post, Req, UseGuards } from "@nestjs/common";
import { CatalogModule } from "../catalog/catalog.module";
import { CustomerAuthGuard, type CustomerRequest } from "../customers/customer-auth.guard";
import { CustomersModule } from "../customers/customers.module";
import { OrdersService } from "./orders.service";
import { OrderHistoryService } from "./order-history.service";

@Controller("orders")
@UseGuards(CustomerAuthGuard)
class OrdersController {
  constructor(private readonly orders: OrdersService, private readonly history: OrderHistoryService) {}

  @Post()
  @Header("Cache-Control", "private, no-store")
  confirm(@Req() request: CustomerRequest, @Body() body: unknown) {
    return this.orders.confirm(request.customer.id, body);
  }

  @Get()
  @Header("Cache-Control", "private, no-store")
  list(@Req() request: CustomerRequest) {
    return this.history.list(request.customer.id);
  }

  @Get(":id")
  @Header("Cache-Control", "private, no-store")
  detail(@Req() request: CustomerRequest, @Param("id") id: string) {
    return this.history.detail(request.customer.id, id);
  }
}

@Module({ imports: [CatalogModule, CustomersModule], controllers: [OrdersController], providers: [OrdersService, OrderHistoryService] })
export class OrdersModule {}

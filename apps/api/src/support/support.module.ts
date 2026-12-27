import { Body, Controller, Get, Header, Headers, HttpCode, Module, Post, Req, UseGuards } from "@nestjs/common";
import { CatalogModule } from "../catalog/catalog.module";
import { CustomerAuthGuard, type CustomerRequest } from "../customers/customer-auth.guard";
import { CustomersModule } from "../customers/customers.module";
import { PqrsService } from "./pqrs.service";
import { PqrsInboxController, PqrsStaffController } from "./pqrs-inbox.controller";
import { PqrsInboxService } from "./pqrs-inbox.service";
import { PqrsStaffAuth, PqrsStaffGuard } from "./pqrs-staff-auth";

@Controller("support/cases")
class SupportController {
  constructor(private readonly cases: PqrsService) {}

  @Get("orders")
  @UseGuards(CustomerAuthGuard)
  @Header("Cache-Control", "private, no-store")
  orders(@Req() request: CustomerRequest) {
    return this.cases.orders(request.customer.id);
  }

  @Post()
  @Header("Cache-Control", "private, no-store")
  file(@Body() body: unknown, @Headers("authorization") authorization?: string) {
    return this.cases.file(body, authorization);
  }

  @Post("lookup")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  lookup(@Body() body: unknown) {
    return this.cases.consult(body);
  }
}

@Module({
  imports: [CatalogModule, CustomersModule],
  controllers: [SupportController, PqrsInboxController, PqrsStaffController],
  providers: [PqrsService, PqrsInboxService, PqrsStaffAuth, PqrsStaffGuard],
})
export class SupportModule {}

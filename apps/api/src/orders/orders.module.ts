import { Body, Controller, Get, Header, HttpCode, Module, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { CatalogModule } from "../catalog/catalog.module";
import { CustomerAuthGuard, type CustomerRequest } from "../customers/customer-auth.guard";
import { CustomersModule } from "../customers/customers.module";
import { OrdersService } from "./orders.service";
import { OrderHistoryService } from "./order-history.service";
import { OrderNotificationsService } from "./order-notifications.service";
import { SimulatedPaymentsService } from "./simulated-payments.service";
import { ReservationCancellationService } from "./reservation-cancellation.service";
import { downloadPrivateDocument } from "../uploads/private-document";

@Controller("orders")
@UseGuards(CustomerAuthGuard)
class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly history: OrderHistoryService,
    private readonly notifications: OrderNotificationsService,
    private readonly payments: SimulatedPaymentsService,
    private readonly reservations: ReservationCancellationService,
  ) {}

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

  @Get("notifications")
  @Header("Cache-Control", "private, no-store")
  notices(@Req() request: CustomerRequest, @Query() query: unknown) {
    return this.notifications.list(request.customer.id, query);
  }

  @Get("notifications/count")
  @Header("Cache-Control", "private, no-store")
  noticeCount(@Req() request: CustomerRequest) {
    return this.notifications.countUnread(request.customer.id);
  }

  @Post("notifications/:id/read")
  @HttpCode(204)
  @Header("Cache-Control", "private, no-store")
  markNoticeRead(@Req() request: CustomerRequest, @Param("id") id: string) {
    return this.notifications.markRead(request.customer.id, id);
  }

  @Get(":id")
  @Header("Cache-Control", "private, no-store")
  detail(@Req() request: CustomerRequest, @Param("id") id: string) {
    return this.history.detail(request.customer.id, id);
  }

  @Get(":id/returns/:caseId/refund-receipt")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async refundReceipt(@Req() request: CustomerRequest, @Param("id") id: string, @Param("caseId") caseId: string) {
    return downloadPrivateDocument(await this.history.refundReceipt(request.customer.id, id, caseId));
  }

  @Post(":id/simulated-payment")
  @Header("Cache-Control", "private, no-store")
  simulatePayment(@Req() request: CustomerRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.payments.simulate(request.customer.id, id, body);
  }

  @Post(":id/cancel-reservation")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  cancelReservation(@Req() request: CustomerRequest, @Param("id") id: string) {
    return this.reservations.cancel(request.customer.id, id);
  }
}

@Module({
  imports: [CatalogModule, CustomersModule],
  controllers: [OrdersController],
  providers: [OrdersService, OrderHistoryService, OrderNotificationsService, SimulatedPaymentsService, ReservationCancellationService],
})
export class OrdersModule {}

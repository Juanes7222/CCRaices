import { Body, Controller, ForbiddenException, Get, Header, Headers, HttpCode, Injectable, Param, Post, Query, Req, UploadedFile, UploadedFiles, UseGuards, UseInterceptors } from "@nestjs/common";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import type { CustomerRequest } from "../customers/customer-auth.guard";
import { CustomerAuthService } from "../customers/customer-auth.service";
import { downloadPrivateDocument, type UploadedDocument } from "../uploads/private-document";
import { CatalogAdminService } from "./catalog-admin.service";
import { InternalRequestEvidenceUpload } from "./internal-request-filing";
import { CatalogDatabase } from "../catalog/catalog.database";
import { supplierDemoDatabase } from "./supplier-access";
import { RefundReceiptUpload } from "../support/pqrs-returns";
import { internalSalesReport } from "./sales-report";

@Injectable()
export class InternalSessionGuard implements CanActivate {
  constructor(private readonly accounts: CustomerAuthService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<CustomerRequest>();
    request.customer = await this.accounts.authenticate(request.headers.authorization, "internal");
    return true;
  }
}

@Controller("internal")
export class InternalAccessController {
  constructor(
    private readonly accounts: CustomerAuthService,
    private readonly catalog: CatalogAdminService,
    private readonly database: CatalogDatabase,
  ) {}

  @Get("reports")
  @UseGuards(InternalSessionGuard)
  @Header("Cache-Control", "private, no-store")
  async reports(@Req() request: CustomerRequest, @Query() query: { store?: string }) {
    const access = await this.catalog.requireInternalAccess(request.customer);
    if (access.role !== "a1" && access.role !== "a2") throw new ForbiddenException("Necesitas acceso de administrador para ver los reportes.");
    return internalSalesReport(await supplierDemoDatabase(this.database.client), query, query.store);
  }

  @Post("login")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  login(@Body() body: unknown) {
    return this.accounts.loginInternal(body, async customer => { await this.catalog.requireInternalAccess(customer); });
  }

  @Get("me")
  @UseGuards(InternalSessionGuard)
  @Header("Cache-Control", "private, no-store")
  profile(@Req() request: CustomerRequest) {
    return this.catalog.requireInternalAccess(request.customer);
  }

  @Get("inbox")
  @UseGuards(InternalSessionGuard)
  @Header("Cache-Control", "private, no-store")
  inbox(@Req() request: CustomerRequest, @Query() query: unknown) {
    return this.catalog.internalInbox(request.customer, query);
  }

  @Get("requests/types")
  @UseGuards(InternalSessionGuard)
  @Header("Cache-Control", "private, no-store")
  requestOptions(@Req() request: CustomerRequest) {
    return this.catalog.requestOptions(request.customer);
  }

  @Post("requests")
  @UseGuards(InternalSessionGuard)
  @UseInterceptors(InternalRequestEvidenceUpload)
  @Header("Cache-Control", "private, no-store")
  fileRequest(@Req() request: CustomerRequest, @Body() body: unknown, @UploadedFiles() files?: UploadedDocument[]) {
    return this.catalog.fileRequest(request.customer, body, files);
  }

  @Post("requests/:id/work")
  @UseGuards(InternalSessionGuard)
  @UseInterceptors(InternalRequestEvidenceUpload)
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  recordRequestWork(@Req() request: CustomerRequest, @Param("id") id: string, @Body() body: unknown,
    @UploadedFiles() files?: UploadedDocument[],
  ) {
    return this.catalog.recordRequestWork(request.customer, id, body, files);
  }

  @Get("requests/:id/evidence/:evidenceId")
  @UseGuards(InternalSessionGuard)
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async evidence(@Req() request: CustomerRequest, @Param("id") id: string, @Param("evidenceId") evidenceId: string) {
    return downloadPrivateDocument(await this.catalog.requestEvidence(request.customer, id, evidenceId));
  }

  @Get("cases/:source/:id")
  @UseGuards(InternalSessionGuard)
  @Header("Cache-Control", "private, no-store")
  caseDetail(@Req() request: CustomerRequest, @Param("source") source: string, @Param("id") id: string) {
    return this.catalog.internalCase(request.customer, source, id);
  }

  @Post("cases/:source/:id")
  @UseGuards(InternalSessionGuard)
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  changeCase(@Req() request: CustomerRequest, @Param("source") source: string, @Param("id") id: string, @Body() body: unknown) {
    return this.catalog.changeInternalCase(request.customer, source, id, body);
  }

  @Post("cases/pqrs/:id/return-decision")
  @UseGuards(InternalSessionGuard)
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  decideReturn(@Req() request: CustomerRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.catalog.decidePqrsReturn(request.customer, id, body);
  }

  @Post("cases/pqrs/:id/return-progress")
  @UseGuards(InternalSessionGuard)
  @UseInterceptors(RefundReceiptUpload)
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  recordReturnProgress(@Req() request: CustomerRequest, @Param("id") id: string, @Body() body: unknown,
    @UploadedFile() file?: UploadedDocument,
  ) {
    return this.catalog.recordReturnProgress(request.customer, id, body, file);
  }

  @Get("cases/pqrs/:id/refund-receipt")
  @UseGuards(InternalSessionGuard)
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async refundReceipt(@Req() request: CustomerRequest, @Param("id") id: string) {
    return downloadPrivateDocument(await this.catalog.refundReceipt(request.customer, id));
  }

  @Get("cases/pqrs/:id/return-evidence/:attachmentId")
  @UseGuards(InternalSessionGuard)
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async returnEvidence(@Req() request: CustomerRequest, @Param("id") id: string, @Param("attachmentId") attachmentId: string) {
    return downloadPrivateDocument(await this.catalog.returnEvidence(request.customer, id, attachmentId));
  }

  @Get("notifications")
  @UseGuards(InternalSessionGuard)
  @Header("Cache-Control", "private, no-store")
  notifications(@Req() request: CustomerRequest, @Query() query: unknown) {
    return this.catalog.caseNotifications(request.customer, query);
  }

  @Get("notifications/count")
  @UseGuards(InternalSessionGuard)
  @Header("Cache-Control", "private, no-store")
  notificationCount(@Req() request: CustomerRequest) {
    return this.catalog.unreadCaseNotifications(request.customer);
  }

  @Post("notifications/:id/read")
  @UseGuards(InternalSessionGuard)
  @HttpCode(204)
  @Header("Cache-Control", "private, no-store")
  readNotification(@Req() request: CustomerRequest, @Param("id") id: string) {
    return this.catalog.readCaseNotification(request.customer, id);
  }

  @Post("logout")
  @HttpCode(204)
  @Header("Cache-Control", "private, no-store")
  logout(@Headers("authorization") authorization?: string) {
    return this.accounts.logout(authorization, "internal");
  }
}

@Controller("internal/staff")
@UseGuards(InternalSessionGuard)
export class InternalStaffController {
  constructor(private readonly catalog: CatalogAdminService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  list(@Req() request: CustomerRequest) {
    return this.catalog.staff(request.customer);
  }

  @Post()
  @Header("Cache-Control", "private, no-store")
  add(@Req() request: CustomerRequest, @Body() body: unknown) {
    return this.catalog.addEmployee(request.customer, body);
  }

  @Post(":id")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  update(@Req() request: CustomerRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.catalog.changeEmployee(request.customer, id, body);
  }
}

@Controller("internal/applications")
@UseGuards(InternalSessionGuard)
export class InternalApplicationsController {
  constructor(private readonly catalog: CatalogAdminService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  applications(@Req() request: CustomerRequest, @Query("status") status = "pending", @Query("page") page = "1",
    @Query("q") query = "", @Query("order") order = "default") {
    return this.catalog.applications(request.customer, status, page, query, order);
  }

  @Get(":id")
  @Header("Cache-Control", "private, no-store")
  application(@Req() request: CustomerRequest, @Param("id") id: string) {
    return this.catalog.application(request.customer, id);
  }

  @Post(":id")
  @Header("Cache-Control", "private, no-store")
  review(@Req() request: CustomerRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.catalog.reviewApplication(request.customer, id, body);
  }

  @Post(":id/alta")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  onboard(@Req() request: CustomerRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.catalog.onboardSupplier(request.customer, id, body);
  }

  @Post(":id/activacion")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  activate(@Req() request: CustomerRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.catalog.activateSupplierStore(request.customer, id, body);
  }

  @Post(":id/contract")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  contract(@Req() request: CustomerRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.catalog.updateSupplierContract(request.customer, id, body);
  }

  @Get(":id/documents/:documentId")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async download(@Req() request: CustomerRequest, @Param("id") id: string, @Param("documentId") documentId: string) {
    return downloadPrivateDocument(await this.catalog.downloadApplicationDocument(request.customer, id, documentId));
  }

  @Post(":id/documents/:documentId")
  @Header("Cache-Control", "private, no-store")
  reviewDocument(@Req() request: CustomerRequest, @Param("id") id: string, @Param("documentId") documentId: string, @Body() body: unknown) {
    return this.catalog.reviewApplicationDocument(request.customer, id, documentId, body);
  }
}

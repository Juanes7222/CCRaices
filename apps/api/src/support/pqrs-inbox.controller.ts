import { Body, Controller, Get, Header, Headers, HttpCode, Param, Post, Query, Req, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { downloadPrivateDocument, type UploadedDocument } from "../uploads/private-document";
import { PqrsInboxService } from "./pqrs-inbox.service";
import { PqrsStaffAuth, PqrsStaffGuard, type StaffRequest } from "./pqrs-staff-auth";
import { RefundReceiptUpload } from "./pqrs-returns";

@Controller("support/staff")
export class PqrsStaffController {
  constructor(private readonly auth: PqrsStaffAuth) {}

  @Post("login")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  login(@Body() body: unknown) {
    return this.auth.login(body);
  }

  @Post("logout")
  @HttpCode(204)
  @Header("Cache-Control", "private, no-store")
  logout(@Headers("authorization") authorization?: string) {
    return this.auth.logout(authorization);
  }

  @Get("me")
  @UseGuards(PqrsStaffGuard)
  @Header("Cache-Control", "private, no-store")
  me(@Req() request: StaffRequest) {
    return request.staff;
  }
}

@Controller("support/inbox")
@UseGuards(PqrsStaffGuard)
export class PqrsInboxController {
  constructor(private readonly inbox: PqrsInboxService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  list(@Query() query: unknown) {
    return this.inbox.list(query);
  }

  @Get(":id")
  @Header("Cache-Control", "private, no-store")
  detail(@Param("id") id: string, @Req() request: StaffRequest) {
    return this.inbox.detail(id, request.staff.permissions);
  }

  @Get(":id/attachments/:attachmentId")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async download(@Param("id") id: string, @Param("attachmentId") attachmentId: string) {
    return downloadPrivateDocument(await this.inbox.attachment(id, attachmentId));
  }

  @Post(":id/activities")
  @Header("Cache-Control", "private, no-store")
  record(@Param("id") id: string, @Req() request: StaffRequest, @Body() body: unknown) {
    return this.inbox.record(id, request.staff, body);
  }

  @Post(":id/return-decision")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  decideReturn(@Param("id") id: string, @Req() request: StaffRequest, @Body() body: unknown) {
    return this.inbox.decideReturn(id, request.staff, body);
  }

  @Post(":id/return-progress")
  @UseInterceptors(RefundReceiptUpload)
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  recordReturnProgress(@Param("id") id: string, @Req() request: StaffRequest, @Body() body: unknown,
    @UploadedFile() file?: UploadedDocument,
  ) {
    return this.inbox.recordReturnProgress(id, request.staff, body, file);
  }

  @Get(":id/refund-receipt")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async refundReceipt(@Param("id") id: string) {
    return downloadPrivateDocument(await this.inbox.refundReceipt(id));
  }

  @Post(":id/reopen-requests/:requestId/decision")
  @Header("Cache-Control", "private, no-store")
  decideReopening(@Param("id") id: string, @Param("requestId") requestId: string,
    @Req() request: StaffRequest, @Body() body: unknown) {
    return this.inbox.decideReopening(id, requestId, request.staff, body);
  }
}

import { Body, Controller, Get, Header, Headers, HttpCode, Param, Post, Query, Req, StreamableFile, UseGuards } from "@nestjs/common";
import { PqrsInboxService } from "./pqrs-inbox.service";
import { PqrsStaffAuth, PqrsStaffGuard, type StaffRequest } from "./pqrs-staff-auth";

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
  detail(@Param("id") id: string) {
    return this.inbox.detail(id);
  }

  @Get(":id/attachments/:attachmentId")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async download(@Param("id") id: string, @Param("attachmentId") attachmentId: string) {
    const file = await this.inbox.attachment(id, attachmentId);
    const name = encodeURIComponent(file.name).replace(/['()*]/g, char => "%" + char.charCodeAt(0).toString(16));
    return new StreamableFile(file.content, {
      type: "application/octet-stream",
      disposition: "attachment; filename*=UTF-8''" + name,
      length: file.byteSize,
    });
  }

  @Post(":id/activities")
  @Header("Cache-Control", "private, no-store")
  record(@Param("id") id: string, @Req() request: StaffRequest, @Body() body: unknown) {
    return this.inbox.record(id, request.staff, body);
  }

  @Post(":id/reopen-requests/:requestId/decision")
  @Header("Cache-Control", "private, no-store")
  decideReopening(@Param("id") id: string, @Param("requestId") requestId: string,
    @Req() request: StaffRequest, @Body() body: unknown) {
    return this.inbox.decideReopening(id, requestId, request.staff, body);
  }
}

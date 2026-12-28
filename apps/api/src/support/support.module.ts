import {
  Body, Controller, Get, Header, Headers, HttpCode, Module, Post, Req, UploadedFiles, UseGuards, UseInterceptors,
} from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import limits from "@ccraices/shared/pqrs-attachments.json";
import { CatalogModule } from "../catalog/catalog.module";
import { CustomerAuthGuard, type CustomerRequest } from "../customers/customer-auth.guard";
import { CustomersModule } from "../customers/customers.module";
import { PqrsService } from "./pqrs.service";
import { PqrsInboxController, PqrsStaffController } from "./pqrs-inbox.controller";
import { PqrsInboxService } from "./pqrs-inbox.service";
import { PqrsStaffAuth, PqrsStaffGuard } from "./pqrs-staff-auth";
import { readPqrsUpload } from "./pqrs-attachments";
import type { UploadedDocument } from "../uploads/private-document";
import { scanUpload } from "../uploads/scan";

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

  @Post("with-attachments")
  @Header("Cache-Control", "private, no-store")
  @UseInterceptors(FilesInterceptor("attachments", limits.maxFiles, {
    limits: { fileSize: limits.maxBytes + 1, fields: 1, fieldSize: 16_384, parts: limits.maxFiles + 2 },
  }))
  async fileWithAttachments(@Body("payload") payload: unknown, @UploadedFiles() files: UploadedDocument[] = [],
    @Headers("authorization") authorization?: string) {
    const upload = readPqrsUpload(payload, files);
    await Promise.all(files.map(file => scanUpload(file.buffer)));
    return this.cases.file(upload.body, authorization, upload.attachments);
  }

  @Post("lookup")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  lookup(@Body() body: unknown) {
    return this.cases.consult(body);
  }

  @Post("reopen-requests")
  @Header("Cache-Control", "private, no-store")
  requestReopening(@Body() body: unknown) {
    return this.cases.requestReopening(body);
  }
}

@Module({
  imports: [CatalogModule, CustomersModule],
  controllers: [SupportController, PqrsInboxController, PqrsStaffController],
  providers: [PqrsService, PqrsInboxService, PqrsStaffAuth, PqrsStaffGuard],
})
export class SupportModule {}

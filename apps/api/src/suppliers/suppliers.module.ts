import { Body, Controller, Get, Header, Module, Param, Post, Put, Query, Req, UploadedFile, UploadedFiles, UseGuards, UseInterceptors } from "@nestjs/common";
import { PhotoUpload, photoPayload, webpFile, type PhotoFile } from "../uploads/photo";
import { downloadPrivateDocument, type UploadedDocument } from "../uploads/private-document";
import { CatalogModule } from "../catalog/catalog.module";
import { CustomerAuthGuard, type CustomerRequest } from "../customers/customer-auth.guard";
import { CustomersModule } from "../customers/customers.module";
import { CatalogAdminController } from "./catalog-admin.controller";
import { CatalogAdminService } from "./catalog-admin.service";
import { InternalAccessController, InternalApplicationsController, InternalSessionGuard, InternalStaffController } from "./internal-admin.controller";
import { SupplierOrdersService } from "./supplier-orders.service";
import { SupplierCatalogService } from "./supplier-catalog.service";
import { SupplierRegistrationService } from "./supplier-registration.service";
import { SupplierDocumentUpload } from "./supplier-documents";
import { ShipmentRecordUpload, type ShipmentUploads } from "./supplier-shipment-records";

@Controller("supplier/orders")
@UseGuards(CustomerAuthGuard)
class SupplierOrdersController {
  constructor(private readonly orders: SupplierOrdersService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  list(@Req() request: CustomerRequest, @Query("page") page?: string, @Query("status") status?: string) {
    return this.orders.list(request.customer.id, page, status);
  }

  @Get("summary")
  @Header("Cache-Control", "private, no-store")
  summary(@Req() request: CustomerRequest) {
    return this.orders.summary(request.customer.id);
  }

  @Get("report")
  @Header("Cache-Control", "private, no-store")
  report(@Req() request: CustomerRequest, @Query() query: unknown) {
    return this.orders.report(request.customer.id, query);
  }

  @Get(":id")
  @Header("Cache-Control", "private, no-store")
  detail(@Req() request: CustomerRequest, @Param("id") id: string) {
    return this.orders.detail(request.customer.id, id);
  }

  @Post(":id/fulfillment")
  @Header("Cache-Control", "private, no-store")
  advance(@Req() request: CustomerRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.orders.advance(request.customer.id, id, body);
  }

  @Post(":id/shipment-updates")
  @Header("Cache-Control", "private, no-store")
  addShipmentUpdate(@Req() request: CustomerRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.orders.addShipmentUpdate(request.customer.id, id, body);
  }

  @Post(":id/shipment-records")
  @UseInterceptors(ShipmentRecordUpload)
  @Header("Cache-Control", "private, no-store")
  recordShipment(@Req() request: CustomerRequest, @Param("id") id: string, @Body() body: unknown,
    @UploadedFiles() files?: ShipmentUploads,
  ) {
    return this.orders.recordShipment(request.customer.id, id, body, files);
  }

  @Get(":id/shipment-records/:kind")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async shipmentFile(@Req() request: CustomerRequest, @Param("id") id: string, @Param("kind") kind: string) {
    return downloadPrivateDocument(await this.orders.shipmentFile(request.customer.id, id, kind));
  }
}

@Controller("supplier/registration")
@UseGuards(CustomerAuthGuard)
class SupplierRegistrationController {
  constructor(private readonly registration: SupplierRegistrationService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  read(@Req() request: CustomerRequest) {
    return this.registration.read(request.customer.id);
  }

  @Get(":id/documents")
  @Header("Cache-Control", "private, no-store")
  documents(@Req() request: CustomerRequest, @Param("id") id: string) {
    return this.registration.documents(request.customer.id, id);
  }

  @Get(":id/contract")
  @Header("Cache-Control", "private, no-store")
  contract(@Req() request: CustomerRequest, @Param("id") id: string) {
    return this.registration.contract(request.customer.id, id);
  }

  @Post(":id/contract/accept")
  @Header("Cache-Control", "private, no-store")
  acceptContract(@Req() request: CustomerRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.registration.acceptContract(request.customer.id, id, body);
  }

  @Post(":id/documents")
  @Header("Cache-Control", "private, no-store")
  @UseInterceptors(SupplierDocumentUpload)
  saveDocument(@Req() request: CustomerRequest, @Param("id") id: string, @Body() body: unknown,
    @UploadedFile() file?: UploadedDocument,
  ) {
    return this.registration.saveDocument(request.customer.id, id, body, file);
  }

  @Get(":id/documents/:documentId")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async download(@Req() request: CustomerRequest, @Param("id") id: string, @Param("documentId") documentId: string) {
    return downloadPrivateDocument(await this.registration.downloadDocument(request.customer.id, id, documentId));
  }

  @Post("accept")
  @Header("Cache-Control", "private, no-store")
  accept(@Req() request: CustomerRequest, @Body() body: unknown) {
    return this.registration.accept(request.customer.id, body).then(() => ({ saved: true }));
  }

  @Put("draft")
  @Header("Cache-Control", "private, no-store")
  async draft(@Req() request: CustomerRequest, @Body() body: unknown) {
    await this.registration.saveDraft(request.customer.id, body);
    return { saved: true };
  }

  @Post()
  @Header("Cache-Control", "private, no-store")
  apply(@Req() request: CustomerRequest, @Body() body: unknown) {
    return this.registration.apply(request.customer.id, body);
  }
}

@Controller("supplier/catalog")
@UseGuards(CustomerAuthGuard)
class SupplierCatalogController {
  constructor(private readonly catalog: SupplierCatalogService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  store(@Req() request: CustomerRequest) {
    return this.catalog.store(request.customer.id);
  }

  @Get("categories")
  @Header("Cache-Control", "private, no-store")
  categories(@Req() request: CustomerRequest) {
    return this.catalog.categories(request.customer.id);
  }

  @Post("categories")
  @Header("Cache-Control", "private, no-store")
  addCategory(@Req() request: CustomerRequest, @Body() body: unknown) {
    return this.catalog.addCategory(request.customer.id, body);
  }

  @Get("products/:sku")
  @Header("Cache-Control", "private, no-store")
  product(@Req() request: CustomerRequest, @Param("sku") sku: string) {
    return this.catalog.product(request.customer.id, sku);
  }

  @Get("requests")
  @Header("Cache-Control", "private, no-store")
  list(@Req() request: CustomerRequest, @Query("page") page = "1", @Query("status") status?: string) {
    return this.catalog.list(request.customer.id, page, status);
  }

  @Get("requests/:id")
  @Header("Cache-Control", "private, no-store")
  detail(@Req() request: CustomerRequest, @Param("id") id: string) {
    return this.catalog.detail(request.customer.id, id);
  }

  @Post("requests")
  @Header("Cache-Control", "private, no-store")
  @UseInterceptors(PhotoUpload)
  save(@Req() request: CustomerRequest, @Body() body: unknown, @UploadedFile() file?: PhotoFile) {
    const payload = body && typeof body === "object" && "payload" in body ? photoPayload(body.payload) : body;
    return this.catalog.save(request.customer.id, payload, file);
  }

  @Get("photos/:id")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async photo(@Req() request: CustomerRequest, @Param("id") id: string) {
    return webpFile(await this.catalog.photo(request.customer.id, id));
  }

  @Post("requests/:id/submit")
  @Header("Cache-Control", "private, no-store")
  submit(@Req() request: CustomerRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.catalog.submit(request.customer.id, id, body);
  }
}

@Module({
  imports: [CatalogModule, CustomersModule],
  controllers: [SupplierOrdersController, SupplierRegistrationController, SupplierCatalogController, CatalogAdminController,
    InternalAccessController, InternalApplicationsController, InternalStaffController],
  providers: [SupplierOrdersService, SupplierRegistrationService, SupplierCatalogService, CatalogAdminService, InternalSessionGuard],
})
export class SuppliersModule {}

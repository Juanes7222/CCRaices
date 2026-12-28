import { PhotoUpload, photoPayload, webpFile, type PhotoFile } from "../uploads/photo";
import { Body, Controller, Get, Header, Param, Post, Query, Req, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { CustomerAuthGuard, type CustomerRequest } from "../customers/customer-auth.guard";
import { CatalogAdminService } from "./catalog-admin.service";

@Controller("catalog-admin")
@UseGuards(CustomerAuthGuard)
export class CatalogAdminController {
  constructor(private readonly catalog: CatalogAdminService) {}

  @Get("access")
  @Header("Cache-Control", "private, no-store")
  access(@Req() request: CustomerRequest, @Query("store") store?: string) {
    return this.catalog.access(request.customer, store);
  }

  @Get("applications")
  @Header("Cache-Control", "private, no-store")
  applications(@Req() request: CustomerRequest, @Query("status") status = "pending", @Query("page") page = "1") {
    return this.catalog.applications(request.customer, status, page);
  }

  @Get("applications/:id")
  @Header("Cache-Control", "private, no-store")
  application(@Req() request: CustomerRequest, @Param("id") id: string) {
    return this.catalog.application(request.customer, id);
  }

  @Post("applications/:id")
  @Header("Cache-Control", "private, no-store")
  reviewApplication(@Req() request: CustomerRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.catalog.reviewApplication(request.customer, id, body);
  }

  @Get("requests")
  @Header("Cache-Control", "private, no-store")
  queue(@Req() request: CustomerRequest, @Query("status") status = "submitted", @Query("page") page = "1", @Query("store") store?: string) {
    return this.catalog.queue(request.customer, status, page, store);
  }

  @Get("requests/:id")
  @Header("Cache-Control", "private, no-store")
  detail(@Req() request: CustomerRequest, @Param("id") id: string) {
    return this.catalog.detail(request.customer, id);
  }

  @Get("photos/:id")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async photo(@Req() request: CustomerRequest, @Param("id") id: string) {
    return webpFile(await this.catalog.photo(request.customer, id));
  }

  @Post("requests/:id")
  @Header("Cache-Control", "private, no-store")
  decide(@Req() request: CustomerRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.catalog.decide(request.customer, id, body);
  }

  @Get("store-profile")
  @Header("Cache-Control", "private, no-store")
  storeProfile(@Req() request: CustomerRequest) {
    return this.catalog.storeProfile(request.customer);
  }

  @Post("store-profile")
  @Header("Cache-Control", "private, no-store")
  @UseInterceptors(PhotoUpload)
  updateStoreProfile(@Req() request: CustomerRequest, @Body("profile") profile: unknown, @UploadedFile() photo?: PhotoFile) {
    return this.catalog.updateStoreProfile(request.customer, profile, photo);
  }

  @Get("permissions")
  @Header("Cache-Control", "private, no-store")
  permissions(@Req() request: CustomerRequest) {
    return this.catalog.permissions(request.customer);
  }

  @Post("permissions/verify")
  @Header("Cache-Control", "private, no-store")
  verify(@Req() request: CustomerRequest, @Body() body: unknown) {
    return this.catalog.verify(request.customer, body);
  }

  @Post("permissions")
  @Header("Cache-Control", "private, no-store")
  changePermission(@Req() request: CustomerRequest, @Body() body: unknown) {
    return this.catalog.changePermission(request.customer, body);
  }

  @Post("stores/:store/changes")
  @Header("Cache-Control", "private, no-store")
  @UseInterceptors(PhotoUpload)
  apply(@Req() request: CustomerRequest, @Param("store") store: string, @Body() body: unknown, @UploadedFile() file?: PhotoFile) {
    const payload = body && typeof body === "object" && "payload" in body ? photoPayload(body.payload) : body;
    return this.catalog.applyDirect(request.customer, store, payload, file);
  }

  @Get("stores/:store/products/:sku")
  @Header("Cache-Control", "private, no-store")
  product(@Req() request: CustomerRequest, @Param("store") store: string, @Param("sku") sku: string) {
    return this.catalog.directProduct(request.customer, store, sku);
  }

  @Post("stores/:store/products/:sku")
  @Header("Cache-Control", "private, no-store")
  updateProduct(@Req() request: CustomerRequest, @Param("store") store: string, @Param("sku") sku: string, @Body() body: unknown) {
    return this.catalog.editProduct(request.customer, store, sku, body);
  }
}

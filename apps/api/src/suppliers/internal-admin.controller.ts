import { Body, Controller, Get, Header, Headers, HttpCode, Injectable, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import type { CustomerRequest } from "../customers/customer-auth.guard";
import { CustomerAuthService } from "../customers/customer-auth.service";
import { downloadPrivateDocument } from "../uploads/private-document";
import { CatalogAdminService } from "./catalog-admin.service";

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
  constructor(private readonly accounts: CustomerAuthService, private readonly catalog: CatalogAdminService) {}

  @Post("login")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  login(@Body() body: unknown) {
    return this.accounts.loginInternal(body, customer => this.catalog.requireInternalAccess(customer));
  }

  @Get("me")
  @UseGuards(InternalSessionGuard)
  @Header("Cache-Control", "private, no-store")
  async profile(@Req() request: CustomerRequest) {
    await this.catalog.requireInternalAccess(request.customer);
    return request.customer;
  }

  @Post("logout")
  @HttpCode(204)
  @Header("Cache-Control", "private, no-store")
  logout(@Headers("authorization") authorization?: string) {
    return this.accounts.logout(authorization, "internal");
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

import { Body, Controller, Delete, Get, Header, Headers, HttpCode, Module, Param, Post, Put, Req, UseGuards } from "@nestjs/common";
import { CatalogModule } from "../catalog/catalog.module";
import { CustomerAuthGuard, type CustomerRequest } from "./customer-auth.guard";
import { CustomerAuthService } from "./customer-auth.service";
import { CustomerCartService } from "./customer-cart.service";
import { CustomerAddressesService } from "./customer-addresses.service";
import { FirebaseGoogleService } from "./firebase-google.service";

@Controller("customers")
class CustomersController {
  constructor(
    private readonly accounts: CustomerAuthService,
    private readonly cart: CustomerCartService,
    private readonly addresses: CustomerAddressesService,
  ) {}

  @Post("register")
  @Header("Cache-Control", "private, no-store")
  register(@Body() body: unknown) {
    return this.accounts.register(body);
  }

  @Post("login")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  login(@Body() body: unknown) {
    return this.accounts.login(body);
  }

  @Post("google")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  loginWithGoogle(@Body() body: unknown) {
    return this.accounts.loginWithGoogle(body);
  }

  @Post("me/google")
  @UseGuards(CustomerAuthGuard)
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  linkGoogle(@Req() request: CustomerRequest, @Body() body: unknown) {
    return this.accounts.linkGoogle(request.customer, body);
  }

  @Post("logout")
  @HttpCode(204)
  logout(@Headers("authorization") authorization?: string) {
    return this.accounts.logout(authorization);
  }

  @Get("me")
  @UseGuards(CustomerAuthGuard)
  @Header("Cache-Control", "private, no-store")
  profile(@Req() request: CustomerRequest) {
    return request.customer;
  }

  @Get("me/cart")
  @UseGuards(CustomerAuthGuard)
  @Header("Cache-Control", "private, no-store")
  readCart(@Req() request: CustomerRequest) {
    return this.cart.read(request.customer.id);
  }

  @Put("me/cart")
  @UseGuards(CustomerAuthGuard)
  @Header("Cache-Control", "private, no-store")
  saveCart(@Req() request: CustomerRequest, @Body() body: unknown) {
    return this.cart.save(request.customer.id, body);
  }

  @Get("me/addresses")
  @UseGuards(CustomerAuthGuard)
  @Header("Cache-Control", "private, no-store")
  listAddresses(@Req() request: CustomerRequest) {
    return this.addresses.list(request.customer.id);
  }

  @Post("me/addresses")
  @UseGuards(CustomerAuthGuard)
  @HttpCode(204)
  @Header("Cache-Control", "private, no-store")
  addAddress(@Req() request: CustomerRequest, @Body() body: unknown) {
    return this.addresses.add(request.customer.id, body);
  }

  @Put("me/addresses/:id")
  @UseGuards(CustomerAuthGuard)
  @HttpCode(204)
  @Header("Cache-Control", "private, no-store")
  editAddress(@Req() request: CustomerRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.addresses.edit(request.customer.id, id, body);
  }

  @Put("me/addresses/:id/default")
  @UseGuards(CustomerAuthGuard)
  @HttpCode(204)
  @Header("Cache-Control", "private, no-store")
  setDefaultAddress(@Req() request: CustomerRequest, @Param("id") id: string) {
    return this.addresses.setDefault(request.customer.id, id);
  }

  @Delete("me/addresses/:id")
  @UseGuards(CustomerAuthGuard)
  @HttpCode(204)
  @Header("Cache-Control", "private, no-store")
  removeAddress(@Req() request: CustomerRequest, @Param("id") id: string) {
    return this.addresses.remove(request.customer.id, id);
  }
}

@Module({
  imports: [CatalogModule],
  controllers: [CustomersController],
  providers: [CustomerAuthService, CustomerAuthGuard, CustomerCartService, CustomerAddressesService, FirebaseGoogleService],
  exports: [CustomerAuthService, CustomerAuthGuard],
})
export class CustomersModule {}

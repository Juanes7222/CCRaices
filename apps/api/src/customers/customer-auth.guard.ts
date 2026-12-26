import type { CustomerProfile } from "@ccraices/shared/customers";
import { Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { CustomerAuthService } from "./customer-auth.service";

export type CustomerRequest = { headers: { authorization?: string }; customer: CustomerProfile };

@Injectable()
export class CustomerAuthGuard implements CanActivate {
  constructor(private readonly accounts: CustomerAuthService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<CustomerRequest>();
    request.customer = await this.accounts.authenticate(request.headers.authorization);
    return true;
  }
}

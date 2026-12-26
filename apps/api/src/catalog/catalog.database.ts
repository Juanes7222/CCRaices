import { createPrismaClient } from "@ccraices/database/client";
import { Injectable, type OnApplicationShutdown } from "@nestjs/common";

@Injectable()
export class CatalogDatabase implements OnApplicationShutdown {
  private readonly url = process.env.CATALOG_DATABASE_URL ?? process.env.DATABASE_URL;
  readonly client = this.url ? createPrismaClient(this.url) : undefined;

  async onApplicationShutdown() {
    await this.client?.$disconnect();
  }
}

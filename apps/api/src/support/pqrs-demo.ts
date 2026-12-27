import { ServiceUnavailableException } from "@nestjs/common";
import type { CatalogDatabase } from "../catalog/catalog.database";

export async function pqrsDemoClient(database: CatalogDatabase) {
  const client = database.client;
  if (client) {
    const [db] = await client.$queryRaw<{ demo: boolean }[]>`
      SELECT current_database() = 'ccraices_demo' AS demo
    `;
    if (db.demo) return client;
  }
  throw new ServiceUnavailableException("La atención de prueba no está disponible.");
}

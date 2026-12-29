import type { CatalogDatabase } from "../catalog/catalog.database";
import { ServiceUnavailableException } from "@nestjs/common";

type Client = NonNullable<CatalogDatabase["client"]>;

export async function supplierDemoDatabase(db: Client | undefined) {
  const [database] = db ? await db.$queryRaw<{ demo: boolean }[]>`SELECT current_database() = 'ccraices_demo' AS demo` : [];
  if (!db || !database?.demo) throw new ServiceUnavailableException("El portal de proveedores de prueba no está disponible.");
  return db;
}

export async function lockSupplierAccount(client: Pick<Client, "$queryRaw">, customerId: string) {
  await client.$queryRaw`
    SELECT pg_advisory_xact_lock(hashtextextended(${"raices:supplier-account:" + customerId}, 0))::text
  `;
}

import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { parseEnv } from "node:util";
import type { BrowserContext } from "@playwright/test";
import type { createPrismaClient as createClient } from "../../packages/database/src/client";

const root = resolve(__dirname, "../..");
export const web = "http://127.0.0.1:3000";
export const api = "http://127.0.0.1:3001";
export const admin = "http://127.0.0.1:3002";

export function openDemoDatabase() {
  const envFile = resolve(root, ".env");
  const env = existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")) : {};
  const value = process.env.PRISMA_DATABASE_URL ?? env.PRISMA_DATABASE_URL;
  if (!value) throw new Error("Configura PRISMA_DATABASE_URL con pnpm dev:setup.");
  const url = new URL(value);
  if (!["postgresql:", "postgres:"].includes(url.protocol) || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
    throw new Error("La prueba requiere un PostgreSQL de desarrollo local.");
  }
  url.pathname = "/ccraices_demo";
  // Use the same built workspace client as the API without adding dependencies to the test runner.
  const requireDatabase = createRequire(resolve(root, "packages/database/package.json"));
  const { createPrismaClient }: { createPrismaClient: typeof createClient } = requireDatabase("@ccraices/database/client");
  return createPrismaClient(url.toString());
}

type DB = ReturnType<typeof openDemoDatabase>;

export async function prepareReviewer(db: DB, context: BrowserContext, email: string) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 20 * 60_000);
  await db.customer.create({ data: {
    name: "Equipo Raíces de prueba",
    email,
    googleFirebaseUid: email,
    catalogCreator: { create: {} },
    sessions: { create: {
      tokenDigest: createHash("sha256").update(token).digest("hex"),
      expiresAt,
      audience: "internal",
    } },
  } });
  await context.addCookies([{
    name: "raices_internal", value: token, url: admin, httpOnly: true, sameSite: "Lax",
    expires: Math.floor(expiresAt.getTime() / 1000),
  }]);
}

export async function releaseDemoAccounts(db: DB, supplierEmail: string, reviewerEmail: string, buyerEmail: string) {
  const [supplier, reviewer] = await Promise.all([
    db.customer.findUnique({ where: { email: supplierEmail }, select: { id: true } }),
    db.customer.findUnique({ where: { email: reviewerEmail }, select: { id: true } }),
  ]);
  const stores = supplier ? await db.supplierOnboarding.findMany({
    where: { application: { customerId: supplier.id } }, select: { storeId: true },
  }) : [];
  await db.$transaction(async tx => {
    await tx.store.updateMany({ where: { id: { in: stores.map(store => store.storeId) } }, data: { isPublished: false } });
    await tx.customerSession.deleteMany({ where: { customer: { email: { in: [supplierEmail, reviewerEmail, buyerEmail] } } } });
    if (reviewer) await tx.catalogCreator.deleteMany({ where: { customerId: reviewer.id } });
  });
}

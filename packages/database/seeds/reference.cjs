const { resolve } = require("node:path");
const { config } = require("dotenv");

const permissionCodes = ["read", "create", "attach", "comment", "respond", "assign", "advance", "report", "providers", "customers", "orders"];

async function seedReference(prisma) {
  await prisma.employeePermissionDefinition.createMany({
    data: permissionCodes.map((code) => ({ code })),
    skipDuplicates: true,
  });
}

async function main() {
  config({ path: resolve(__dirname, "../../../.env"), quiet: true });
  const { PRISMA_DATABASE_URL } = process.env;
  if (!PRISMA_DATABASE_URL) {
    throw new Error("PRISMA_DATABASE_URL is required to seed reference data.");
  }

  const { createPrismaClient } = require("../dist/client.js");
  const prisma = createPrismaClient(PRISMA_DATABASE_URL);
  try {
    await seedReference(prisma);
    console.log("Catálogos de referencia cargados.");
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { seedReference };

const { resolve } = require("node:path");
const { config } = require("dotenv");

const categoryCodes = ["CLI", "PQR", "PRO", "COM", "ECO", "LOG", "TEC", "ADM", "PUB", "SEG", "EMP", "JUR", "OTR"];
const criticalCategories = new Set(["ADM", "COM", "ECO", "JUR", "LOG", "PRO", "PUB", "SEG", "TEC"]);
const permissionCodes = ["read", "create", "attach", "comment", "respond", "assign", "advance", "report", "providers", "customers", "orders"];
const knownRequestNames = {
  "SOL-01": "Postulación de nuevo producto",
  "SOL-25": "Otras solicitudes",
};

async function seedReference(prisma) {
  const categories = categoryCodes.map((code) => ({ code, requiresAdminApproval: criticalCategories.has(code) }));
  const requestTypes = Array.from({ length: 25 }, (_, index) => {
    const code = `SOL-${String(index + 1).padStart(2, "0")}`;
    return { code, name: knownRequestNames[code] ?? null };
  });

  await prisma.$transaction([
    prisma.requestCategory.createMany({ data: categories, skipDuplicates: true }),
    prisma.requestType.createMany({ data: requestTypes, skipDuplicates: true }),
    prisma.employeePermissionDefinition.createMany({
      data: permissionCodes.map((code) => ({ code })),
      skipDuplicates: true,
    }),
  ]);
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

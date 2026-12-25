const stores = [
  { slug: "ruben", unitNumber: "101", name: "Rubén y Cueros", category: "Marroquinería", themeColor: "#825034" },
  { slug: "luis", unitNumber: "102", name: "Los Zapatos de Luis", category: "Calzado", themeColor: "#725033" },
  { slug: "laura", unitNumber: "103", name: "La Tienda de Laura", category: "Regalos tejidos", themeColor: "#934f44" },
  { slug: "dana", unitNumber: "104", name: "La Tienda de Dana", category: "Vestidos y moda", themeColor: "#743a42" },
  { slug: "rosa", unitNumber: "105", name: "La Tienda de Rosa", category: "Tejidos y hogar", themeColor: "#48613d" },
  { slug: "juan", unitNumber: "106", name: "Bordados de Juan", category: "Bordados", themeColor: "#48605b" },
  { slug: "camilo", unitNumber: "107", name: "Estampados de Camilo", category: "Estampados", themeColor: "#68504a" },
];

async function seedDemo(prisma) {
  if (process.env.APP_MODE !== "demo") {
    throw new Error("El seed demo requiere APP_MODE=demo.");
  }

  await prisma.$transaction(async (tx) => {
    const [target] = await tx.$queryRaw`SELECT current_database() AS name`;
    if (target?.name !== "ccraices_demo") {
      throw new Error("El seed demo solo puede escribir en ccraices_demo.");
    }

    await tx.$executeRaw`SELECT pg_advisory_xact_lock(20261225, 1)`;
    const publishedAt = new Date();

    for (const store of stores) {
      const { id: storeId } = await tx.store.upsert({
        where: { slug: store.slug },
        update: {},
        create: {
          ...store,
          facadeImageKey: `imagenes/fachadas/${store.slug}.webp`,
          isPublished: true,
        },
        select: { id: true },
      });

      await tx.storeMedia.createMany({
        data: [1, 2, 3].map((position) => ({
          storeId,
          position,
          assetKey: `imagenes/media/${store.slug}-${position}.webp`,
        })),
        skipDuplicates: true,
      });

      for (let position = 1; position <= 12; position++) {
        const number = String(position).padStart(2, "0");
        const sku = `${store.slug}-${number}`;
        const product = await tx.product.upsert({
          where: { sku },
          update: {},
          create: { sku, storeId },
          select: { id: true, storeId: true },
        });
        if (product.storeId !== storeId) {
          throw new Error(`El SKU demo ${sku} ya pertenece a otra tienda.`);
        }

        const productId = product.id;
        await tx.productVersion.upsert({
          where: { productId_version: { productId, version: 1 } },
          update: {},
          create: {
            productId,
            version: 1,
            status: "PUBLISHED",
            name: `Demo ${store.name} ${number}`,
            description: "Ficha sintética para evaluar el catálogo.",
            imageKey: `imagenes/productos/${sku}.webp`,
            priceCop: `${20_000 + (position * 2_500)}.50`,
            weightKg: "0.250",
            packedWeightKg: "0.350",
            weightSource: "Dato sintético, sin verificación física",
            publishedAt,
          },
        });

        await tx.inventory.createMany({
          data: [{ productId, onHand: 5 + position }],
          skipDuplicates: true,
        });
      }
    }
  }, { timeout: 30_000 });
}

module.exports = { seedDemo };

const { stores, products } = require("./catalogo-demo.json");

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
    await tx.shippingSettings.createMany({
      data: [{ id: 1, freightCop: 17500 }],
      skipDuplicates: true,
    });
    const publishedAt = new Date();

    for (const store of stores) {
      const { id: storeId } = await tx.store.upsert({
        where: { slug: store.slug },
        update: {},
        create: { ...store, isPublished: true },
        select: { id: true },
      });
      await tx.store.updateMany({
        where: { id: storeId, description: null, profileRevision: 1 },
        data: store,
      });

      const items = products.filter(({ storeSlug }) => storeSlug === store.slug);
      await tx.productCategory.createMany({
        data: [...new Set(items.map(item => item.category))].map(name => ({ storeId, name })),
        skipDuplicates: true,
      });
      const categories = await tx.productCategory.findMany({ where: { storeId } });
      for (const item of items) {
        const category = categories.find(c => c.name.localeCompare(item.category, "es", { sensitivity: "base" }) === 0);
        if (!category) throw new Error("Falta la categoría demo de " + item.sku);
        const product = await tx.product.upsert({
          where: { sku: item.sku },
          update: {},
          create: { sku: item.sku, storeId },
          select: { id: true, storeId: true },
        });
        if (product.storeId !== storeId) {
          throw new Error(`El SKU demo ${item.sku} ya pertenece a otra tienda.`);
        }

        const productId = product.id;
        const key = { productId_version: { productId, version: 1 } };
        const existing = await tx.productVersion.findUnique({
          where: key,
          select: { description: true, imageKey: true },
        });
        const legacy = existing?.description === "Ficha sintética para evaluar el catálogo.";
        const fields = {
          name: item.name,
          description: item.description,
          category: category.name,
          categoryId: category.id,
          displayColor: item.color,
          leadTime: item.leadTime,
          imageKey: item.imageKey ?? null,
          priceCop: item.price,
          weightKg: item.weight,
          packedWeightKg: item.packedWeight,
          weightSource: "Datos de evaluación del Anexo A de la Guía Maestra V2.0",
        };
        const variants = item.variants.map((label, index) => ({
          position: index + 1,
          label,
          color: item.color,
        }));

        if (!existing) {
          await tx.productVersion.create({
            data: {
              ...fields,
              productId,
              version: 1,
              status: "PUBLISHED",
              publishedAt,
              variants: { create: variants },
            },
          });
        } else if (legacy) {
          await tx.productVersion.update({
            where: key,
            data: { ...fields, variants: { deleteMany: {}, create: variants } },
          });

          const previousStock = 5 + Number(item.sku.slice(-2));
          await tx.inventory.updateMany({
            where: { productId, onHand: previousStock, reserved: 0 },
            data: { onHand: item.stock },
          });
        } else if (!existing.imageKey && item.imageKey) {
          await tx.productVersion.update({
            where: key,
            data: { imageKey: item.imageKey },
          });
        }

        await tx.inventory.createMany({
          data: [{ productId, onHand: item.stock }],
          skipDuplicates: true,
        });
      }
    }
  }, { timeout: 30_000 });
}

module.exports = { seedDemo };

import { createPrismaClient } from "@ccraices/database/client";
import { z } from "zod";
import { databaseTime } from "../orders/order-state";
import { lockInternalAccess, rolePermissions } from "../internal/staff-access";
import { lockSupplierAccount } from "./supplier-access";
import { reviewCatalog } from "./review-catalog";
import { reviewApplication } from "./review-applications";

type Database = ReturnType<typeof createPrismaClient>;

async function manageAccess(db: Database, action: "invite" | "revoke", args: string[]) {
  const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9-]{1,64}$/).safeParse(args[0]);
  const email = z.string().trim().toLowerCase().max(254).pipe(z.email()).safeParse(args[1]);
  if (!slug.success || !email.success) throw new Error("Uso: pnpm supplier:" + action + " tienda correo@example.com");
  const [store, customer] = await Promise.all([
    db.store.findUnique({ where: { slug: slug.data }, select: { id: true, name: true, isPublished: true } }),
    db.customer.findUnique({ where: { email: email.data }, select: { id: true, googleFirebaseUid: true } }),
  ]);
  if (!store || !customer) throw new Error("Comprueba la tienda y el correo de la cuenta de Raíces.");
  await db.$transaction(async tx => {
    const customerId = customer.id;
    await lockSupplierAccount(tx, customerId);
    const now = await databaseTime(tx);
    const current = await tx.supplierMembership.findFirst({ where: { customerId, revokedAt: null } });
    if (action === "revoke") {
      if (!current || current.storeId !== store.id) throw new Error("Esta cuenta no está vinculada a esa tienda.");
      await tx.supplierMembership.update({ where: { id: current.id }, data: { revokedAt: now } });
      return;
    }
    if (!store.isPublished) throw new Error("La tienda debe estar publicada.");
    if (!customer.googleFirebaseUid) throw new Error("Para verificar el correo, vincula Google en Mi cuenta.");
    if (current) {
      if (current.acceptedAt || current.expiresAt > now) throw new Error("La cuenta ya tiene acceso o una invitación vigente.");
      await tx.supplierMembership.update({ where: { id: current.id }, data: { revokedAt: now } });
    }
    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    await tx.supplierMembership.create({ data: { customerId, storeId: store.id, invitedAt: now, expiresAt, permissions: ["requests", "orders"] } });
  });
  console.log(action === "invite" ? "Invitación disponible durante 7 días en el portal de " + store.name + "."
    : "Invitación o acceso revocado para " + store.name + ".");
}

async function reviewApplications(db: Database, args: string[]) {
  if (!args.length) {
    const applications = await db.supplierApplication.findMany({
      where: { status: "pending", storeId: null }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, businessName: true, reason: true, createdAt: true, customer: { select: { email: true, name: true } } },
    });
    if (!applications.length) console.log("No hay postulaciones pendientes.");
    for (const entry of applications) console.log(JSON.stringify(entry));
    return;
  }
  const id = z.uuid().safeParse(args[1]);
  if (args[0] === "show" && id.success) {
    const application = await db.supplierApplication.findUnique({
      where: { id: id.data, storeId: null },
      select: {
        id: true, businessName: true, reason: true, status: true, dossier: true,
        createdAt: true, reviewedAt: true, decision: true, customer: { select: { email: true, name: true } },
      },
    });
    if (!application) throw new Error("No se encontró la postulación.");
    console.log(JSON.stringify(application, null, 2));
    return;
  }
  const decision = z.string().trim().min(3).max(500).regex(/^[^\p{Cc}]+$/u).safeParse(args[2]);
  const approve = args[0] === "approve";
  if (!id.success || (!approve && (args[0] !== "decline" || !decision.success))) {
    throw new Error('Uso: pnpm supplier:applications approve ID o decline ID "Motivo de la decisión"');
  }
  await reviewApplication(db, id.data, approve ? "approved" : "declined", decision.data ?? null);
  console.log("Decisión publicada. El acceso a pedidos se gestiona por invitación.");
}

async function main() {
  const [action, ...args] = process.argv.slice(2);
  const url = new URL(process.env.PRISMA_DATABASE_URL ?? "invalid:");
  if (!["postgres:", "postgresql:"].includes(url.protocol)
    || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) || url.search || url.hash) {
    throw new Error("Configura la conexión administrativa al PostgreSQL local.");
  }
  url.pathname = "/ccraices_demo";
  const db = createPrismaClient(url.href);
  try {
    if (action === "invite" || action === "revoke") await manageAccess(db, action, args);
    else if (action === "applications") await reviewApplications(db, args);
    else if (action === "catalog") await reviewCatalog(db, args);
    else if (action === "creator") {
      const email = z.string().trim().toLowerCase().max(254).pipe(z.email()).parse(args[0]);
      const account = await db.customer.findUnique({ where: { email }, select: { id: true, googleFirebaseUid: true } });
      if (!account?.googleFirebaseUid) throw new Error("La cuenta debe existir y tener Google vinculado.");
      await db.catalogCreator.upsert({ where: { customerId: account.id }, create: { customerId: account.id }, update: {} });
      console.log("Cuenta habilitada como creador del catálogo local.");
    } else if (action === "internal-admin") {
      const email = z.string().trim().toLowerCase().max(254).pipe(z.email()).safeParse(args[0]);
      const command = z.enum(["a1", "a2", "suspend"]).safeParse(args[1]);
      const reason = z.string().trim().min(3).max(500).regex(/^[^\p{Cc}]+$/u).safeParse(args[2]);
      if (!email.success || !command.success || !reason.success) throw new Error('Uso: pnpm internal:admin correo@example.com a1|a2|suspend "Motivo"');
      const result = await db.$transaction(async tx => {
        const account = await tx.customer.findUnique({ where: { email: email.data }, select: { id: true, googleFirebaseUid: true } });
        if (!account?.googleFirebaseUid) throw new Error("La cuenta debe existir y tener Google vinculado.");
        await lockInternalAccess(tx, account.id);
        const current = await tx.internalStaffAccess.findUnique({ where: { customerId: account.id } });
        const active = command.data !== "suspend";
        const role = command.data === "suspend" ? current?.role : command.data;
        if (!role || role === "employee") throw new Error("La cuenta no está asignada como A1 o A2.");
        if (current?.role === role && current.active === active) return { role, active };
        const revision = (current?.revision ?? 0) + 1;
        const data = { role, active, permissions: [], revision };
        await tx.internalStaffAccess.upsert({ where: { customerId: account.id }, create: { customerId: account.id, ...data }, update: data });
        await tx.internalStaffEvent.create({ data: { customerId: account.id, ...data, permissions: active ? rolePermissions(role, []) : [],
          reason: reason.data, createdAt: await databaseTime(tx) } });
        return { role, active };
      });
      console.log("Rol " + result.role.toUpperCase() + (result.active ? " habilitado" : " suspendido") + " en el panel interno.");
    } else throw new Error("Usa supplier:invite, supplier:revoke, supplier:applications, supplier:catalog, supplier:creator o internal:admin.");
  } finally {
    await db.$disconnect();
  }
}

void main().catch(error => {
  console.error(error instanceof Error && !("clientVersion" in error) ? error.message
    : "No pudimos gestionar el registro. Comprueba que aplicaste pnpm db:demo.");
  process.exitCode = 1;
});

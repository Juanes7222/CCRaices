import { randomBytes } from "node:crypto";
import { createPrismaClient } from "@ccraices/database/client";
import { hash } from "argon2";
import { z } from "zod";
import { passwordOptions, staffEmail } from "./pqrs-staff-auth";

async function provision() {
  const args = process.argv.slice(2);
  const url = new URL(process.env.PRISMA_DATABASE_URL ?? "invalid:");
  if (!["postgres:", "postgresql:"].includes(url.protocol)
    || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) || url.search || url.hash) {
    throw new Error("Configura la conexión administrativa al PostgreSQL local.");
  }
  url.pathname = "/ccraices_demo";
  const db = createPrismaClient(url.href);
  try {
    if (args[0] === "--link" || args[0] === "--unlink") {
      const email = staffEmail.safeParse(args[1]);
      const panelEmail = staffEmail.safeParse(args[2]);
      const link = args[0] === "--link";
      if (!email.success || (link ? !panelEmail.success || args.length !== 3 : args.length !== 2)) {
        throw new Error("Usa pnpm pqrs:staff --link correo-pqrs correo-panel o pnpm pqrs:staff --unlink correo-pqrs.");
      }
      if (!link) {
        await db.pqrsStaff.update({ where: { email: email.data }, data: { internalCustomerId: null } });
        console.log("Acceso de PQRS retirado de la bandeja del panel.");
        return;
      }
      const panel = await db.customer.findUnique({
        where: { email: panelEmail.data }, select: { id: true, googleFirebaseUid: true, catalogCreator: true,
          internalStaff: { select: { active: true } } },
      });
      if (!panel?.googleFirebaseUid || !(panel.internalStaff?.active ?? !!panel.catalogCreator)) {
        throw new Error("La cuenta indicada debe tener acceso al panel interno.");
      }
      const updated = await db.pqrsStaff.updateMany({
        where: { email: email.data, active: true, OR: [{ internalCustomerId: null }, { internalCustomerId: panel.id }] },
        data: { internalCustomerId: panel.id },
      });
      if (!updated.count) throw new Error("La cuenta de PQRS debe estar activa y libre de otro vínculo.");
      console.log("Acceso de PQRS habilitado en la bandeja del panel.");
      return;
    }
    const email = staffEmail.safeParse(args[0]);
    const name = z.string().trim().min(2).max(100).regex(/^[^\p{Cc}]+$/u).safeParse(args[1]);
    if (!email.success || !name.success) throw new Error('Uso: pnpm pqrs:staff correo@example.com "Nombre del personal"');
    const password = randomBytes(24).toString("base64url");
    await db.pqrsStaff.create({ data: { name: name.data, email: email.data, passwordHash: await hash(password, passwordOptions) } });
    console.log("Cuenta de personal creada para la central en /gestion.html");
    console.log("Correo", email.data);
    console.log("Contraseña generada", password);
  } finally {
    await db.$disconnect();
  }
}

void provision().catch(error => {
  if (error instanceof Error && "code" in error && error.code === "P2002") {
    console.error("Ya existe una cuenta con ese correo o la cuenta del panel ya está vinculada.");
  } else if (error instanceof Error && !("clientVersion" in error)) {
    console.error(error.message);
  } else {
    console.error("No pudimos crear la cuenta. Comprueba que aplicaste pnpm db:demo.");
  }
  process.exitCode = 1;
});

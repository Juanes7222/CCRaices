import { randomBytes } from "node:crypto";
import { createPrismaClient } from "@ccraices/database/client";
import { hash } from "argon2";
import { z } from "zod";
import { passwordOptions, staffEmail } from "./pqrs-staff-auth";

async function provision() {
  const email = staffEmail.safeParse(process.argv[2]);
  const name = z.string().trim().min(2).max(100).regex(/^[^\p{Cc}]+$/u).safeParse(process.argv[3]);
  if (!email.success || !name.success) throw new Error('Uso: pnpm pqrs:staff correo@example.com "Nombre del personal"');
  const url = new URL(process.env.PRISMA_DATABASE_URL ?? "invalid:");
  if (!["postgres:", "postgresql:"].includes(url.protocol)
    || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) || url.search || url.hash) {
    throw new Error("Configura la conexión administrativa al PostgreSQL local.");
  }
  url.pathname = "/ccraices_demo";
  const db = createPrismaClient(url.href);
  try {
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
    console.error("Ya existe una cuenta de personal con ese correo.");
  } else if (error instanceof Error && !("clientVersion" in error)) {
    console.error(error.message);
  } else {
    console.error("No pudimos crear la cuenta. Comprueba que aplicaste pnpm db:demo.");
  }
  process.exitCode = 1;
});

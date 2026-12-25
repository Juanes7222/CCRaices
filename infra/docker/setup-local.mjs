import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";

const composeEnvPath = new URL("../../.env", import.meta.url);
const runtimeEnvPath = new URL("../../.env.local", import.meta.url);
const fileOptions = { encoding: "utf8", flag: "wx", mode: 0o600 };

if (!existsSync(composeEnvPath)) {
  if (existsSync(runtimeEnvPath)) {
    throw new Error("Falta .env y ya existe .env.local. Recupera la configuración de Compose antes de continuar.");
  }

  const adminPassword = randomBytes(24).toString("hex");
  const appPassword = randomBytes(24).toString("hex");
  const redisPassword = randomBytes(24).toString("hex");
  const redisPasswordHash = createHash("sha256").update(redisPassword).digest("hex");

  writeFileSync(composeEnvPath, [
    "POSTGRES_DB=ccraices",
    "POSTGRES_USER=ccraices",
    "POSTGRES_PORT=5432",
    "REDIS_PORT=6379",
    `POSTGRES_ADMIN_PASSWORD=${adminPassword}`,
    `POSTGRES_APP_PASSWORD=${appPassword}`,
    `REDIS_PASSWORD=${redisPassword}`,
    `REDIS_ACL="user default on #${redisPasswordHash} ~bull:* &bull:* +@all -@admin -@dangerous +info +client|setname +client|setinfo"`,
    `PRISMA_DATABASE_URL=postgresql://ccraices:${adminPassword}@127.0.0.1:5432/ccraices`,
    "",
  ].join("\n"), fileOptions);
}

if (!existsSync(runtimeEnvPath)) {
  const env = parseEnv(readFileSync(composeEnvPath, "utf8"));
  if (!env.POSTGRES_APP_PASSWORD || !env.REDIS_PASSWORD || !env.POSTGRES_DB) {
    throw new Error("Configura POSTGRES_DB, POSTGRES_APP_PASSWORD y REDIS_PASSWORD en .env.");
  }

  const postgresPassword = encodeURIComponent(env.POSTGRES_APP_PASSWORD);
  const redisPassword = encodeURIComponent(env.REDIS_PASSWORD);
  const database = encodeURIComponent(env.POSTGRES_DB);

  writeFileSync(runtimeEnvPath, [
    `DATABASE_URL=postgresql://ccraices_app:${postgresPassword}@127.0.0.1:${env.POSTGRES_PORT || 5432}/${database}`,
    `REDIS_URL=redis://default:${redisPassword}@127.0.0.1:${env.REDIS_PORT || 6379}`,
    "",
  ].join("\n"), fileOptions);
}

console.log("Configuración local lista. Se conservaron los archivos existentes.");

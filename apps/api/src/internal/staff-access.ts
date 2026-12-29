import type { createPrismaClient } from "@ccraices/database/client";
import type { CustomerProfile } from "@ccraices/shared/customers";
import labels from "@ccraices/shared/internal-permissions.json";
import type { InternalAccess, InternalPermission, InternalProfile, InternalRole } from "@ccraices/shared/internal-permissions";
import { ForbiddenException } from "@nestjs/common";

type DB = ReturnType<typeof createPrismaClient>;
type Reader = Pick<DB, "internalStaffAccess" | "catalogCreator">;

export const permissions = Object.entries(labels).flatMap(([module, actions]) =>
  Object.keys(actions).map(action => `${module}.${action}` as InternalPermission));
const restricted = new Set<InternalPermission>(["applications.onboard", "applications.activate", "contracts.formalize", "requests.authorize"]);
export const employeePermissions = permissions.filter(permission => !restricted.has(permission));

// A1 handles commercial onboarding. A2 can inspect it and operate catalog and support.
const a2Permissions = permissions.filter(permission => permission.endsWith(".read") ||
  permission.startsWith("catalog.") || permission.startsWith("requests.") || (permission.startsWith("pqrs.") && permission !== "pqrs.reopen"));
const legacyPermissions = permissions.filter(permission => !permission.startsWith("requests."));

export function rolePermissions(role: InternalRole, granted: string[]): InternalPermission[] {
  if (role === "a1") return permissions;
  if (role === "a2") return a2Permissions;
  return employeePermissions.filter(permission => granted.includes(permission));
}

export function hasPermission(access: Pick<InternalAccess, "permissions">, permission: InternalPermission) {
  const module = permission.split(".")[0];
  return access.permissions.includes(permission) && access.permissions.includes(`${module}.read` as InternalPermission) &&
    (!(module === "documents" || module === "contracts") || access.permissions.includes("applications.read"));
}

export async function lockInternalAccess(db: Pick<DB, "$queryRaw">, customerId: string) {
  await db.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"raices:internal-access:" + customerId}, 0))::text`;
}

export async function configuredAccess(db: Pick<DB, "internalStaffAccess">, customerId: string) {
  return db.internalStaffAccess.findUnique({ where: { customerId }, select: { role: true, active: true, permissions: true } });
}

export async function requireInternalProfile(db: Reader, actor: CustomerProfile): Promise<InternalProfile> {
  if (actor.googleConnected) {
    const configured = await configuredAccess(db, actor.id);
    if (configured?.active) return { ...actor, role: configured.role,
      permissions: rolePermissions(configured.role, configured.permissions), canManageStaff: configured.role !== "employee" };
    if (!configured && await db.catalogCreator.findUnique({ where: { customerId: actor.id }, select: { customerId: true } })) {
      return { ...actor, role: "legacy", permissions: legacyPermissions, canManageStaff: false };
    }
  }
  throw new ForbiddenException("Tu cuenta no tiene acceso activo al panel interno.");
}

export async function requireInternalPermission(db: Reader, actor: CustomerProfile, permission: InternalPermission) {
  const access = await requireInternalProfile(db, actor);
  if (!hasPermission(access, permission)) throw new ForbiddenException("Tu cuenta no tiene permiso para esta actuación.");
  return access;
}

export async function requireInternalChange(db: Reader & Pick<DB, "$queryRaw">, actor: CustomerProfile, permission: InternalPermission) {
  await lockInternalAccess(db, actor.id);
  return requireInternalPermission(db, actor, permission);
}

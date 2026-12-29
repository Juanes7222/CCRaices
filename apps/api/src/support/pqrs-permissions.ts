import type { createPrismaClient } from "@ccraices/database/client";
import type { InternalPermission } from "@ccraices/shared/internal-permissions";
import { ForbiddenException } from "@nestjs/common";
import { configuredAccess, hasPermission, lockInternalAccess, permissions, rolePermissions } from "../internal/staff-access";

type DB = ReturnType<typeof createPrismaClient>;

export async function pqrsPermissions(db: Pick<DB, "pqrsStaff" | "internalStaffAccess" | "$queryRaw">, staffId: string, writing = false) {
  const staff = await db.pqrsStaff.findUnique({ where: { id: staffId, active: true }, select: { internalCustomerId: true } });
  if (!staff) throw new ForbiddenException("La cuenta de atención está inactiva.");
  const customerId = staff.internalCustomerId;
  if (writing && customerId) await lockInternalAccess(db, customerId);
  const access = customerId ? await configuredAccess(db, customerId) : null;
  const granted = access ? (access.active ? rolePermissions(access.role, access.permissions) : []) : permissions;
  const effective = granted.filter(permission => permission.startsWith("pqrs.") && hasPermission({ permissions: granted }, permission));
  requirePqrsPermission(effective, "pqrs.read");
  return effective;
}

export function requirePqrsPermission(permissions: InternalPermission[], action: InternalPermission) {
  if (!permissions.includes(action)) throw new ForbiddenException("Tu cuenta no tiene permiso para esta actuación de PQRS.");
}

import type { createPrismaClient } from "@ccraices/database/client";
import type { CustomerProfile } from "@ccraices/shared/customers";
import type { InternalStaffDirectory } from "@ccraices/shared/internal-permissions";
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { databaseTime } from "../orders/order-state";
import { employeePermissions, hasPermission, lockInternalAccess, permissions as permissionCodes, requireInternalProfile, rolePermissions } from "./staff-access";

type DB = ReturnType<typeof createPrismaClient>;
const reason = z.string().trim().min(3).max(500).regex(/^[^\p{Cc}]+$/u);
const createInput = z.strictObject({ email: z.string().trim().toLowerCase().max(254).pipe(z.email()), reason });
const changeInput = z.strictObject({
  revision: z.int().positive(), active: z.boolean(), reason,
  permissions: z.array(z.enum(employeePermissions)).max(employeePermissions.length),
});

async function requireManager(db: Pick<DB, "catalogCreator" | "internalStaffAccess">, actor: CustomerProfile) {
  if (!(await requireInternalProfile(db, actor)).canManageStaff) {
    throw new ForbiddenException("Solo A1 y A2 pueden administrar el acceso del equipo.");
  }
}

export async function listInternalStaff(db: DB, actor: CustomerProfile): Promise<InternalStaffDirectory> {
  return db.$transaction(async tx => {
    await requireManager(tx, actor);
    const rows = await tx.internalStaffAccess.findMany({
      select: { customerId: true, role: true, revision: true, active: true, permissions: true,
        customer: { select: { name: true, email: true } },
        events: { orderBy: { revision: "desc" }, take: 5, select: { reason: true, createdAt: true, role: true, active: true,
          permissions: true, actor: { select: { name: true } } } } },
      orderBy: [{ role: "asc" }, { customer: { name: "asc" } }, { customerId: "asc" }],
    });
    return { delegable: employeePermissions, members: rows.map(({ customerId, customer, events, role, active, revision, permissions }) => ({
      id: customerId, ...customer, role, active, revision, permissions: rolePermissions(role, permissions),
      history: events.map(event => ({ reason: event.reason, actor: event.actor?.name ?? null, createdAt: event.createdAt.toISOString(),
        active: event.active, permissions: permissionCodes.filter(permission => event.permissions.includes(permission)) })),
    })) };
  }, { isolationLevel: "RepeatableRead" });
}

export async function createInternalEmployee(db: DB, actor: CustomerProfile, body: unknown) {
  const parsed = createInput.safeParse(body);
  if (!parsed.success) throw new BadRequestException("Escribe un correo válido y el motivo del alta.");
  await db.$transaction(async tx => {
    await lockInternalAccess(tx, actor.id);
    await requireManager(tx, actor);
    const target = await tx.customer.findUnique({
      where: { email: parsed.data.email }, select: { id: true, googleFirebaseUid: true, catalogCreator: { select: { customerId: true } } },
    });
    if (!target?.googleFirebaseUid) throw new NotFoundException("La persona debe tener una cuenta Raíces vinculada con Google.");
    if (target.id === actor.id || target.catalogCreator) throw new ConflictException("La cuenta ya tiene un acceso administrativo.");
    if (await tx.internalStaffAccess.findUnique({ where: { customerId: target.id } })) {
      throw new ConflictException("La cuenta ya pertenece al equipo interno.");
    }
    await lockInternalAccess(tx, target.id);
    if (await tx.internalStaffAccess.findUnique({ where: { customerId: target.id } })) {
      throw new ConflictException("La cuenta ya pertenece al equipo interno.");
    }
    await tx.internalStaffAccess.create({ data: { customerId: target.id, role: "employee" } });
    await tx.internalStaffEvent.create({ data: { customerId: target.id, actorId: actor.id, reason: parsed.data.reason,
      role: "employee", active: true, permissions: [], revision: 1, createdAt: await databaseTime(tx) } });
  });
  return { saved: true };
}

export async function changeInternalEmployee(db: DB, actor: CustomerProfile, id: string, body: unknown) {
  const parsed = changeInput.safeParse(body);
  if (!z.uuid().safeParse(id).success || !parsed.success) throw new BadRequestException("Revisa la persona, los permisos y el motivo.");
  const { active, revision, reason, permissions: submitted } = parsed.data;
  const permissions = employeePermissions.filter(permission => submitted.includes(permission));
  if (permissions.some(permission => !hasPermission({ permissions }, permission))) {
    throw new BadRequestException("Habilita primero la consulta del módulo. Documentos y contratos requieren consulta de postulaciones.");
  }
  await db.$transaction(async tx => {
    await lockInternalAccess(tx, actor.id);
    await requireManager(tx, actor);
    if (id === actor.id) throw new ForbiddenException("Cada administrador conserva su propia asignación.");
    // Read the role before taking the target lock. Admins never wait on other admins here.
    const targetRole = await tx.internalStaffAccess.findUnique({ where: { customerId: id }, select: { role: true } });
    if (targetRole?.role !== "employee") throw new ForbiddenException("Solo se pueden modificar permisos de empleados desde el panel.");
    await lockInternalAccess(tx, id);
    const target = await tx.internalStaffAccess.findUnique({ where: { customerId: id } });
    if (target?.role !== "employee" || target.revision !== revision) {
      throw new ConflictException("Los permisos cambiaron. Actualiza el panel y revisa la asignación.");
    }
    if (target.active === active && target.permissions.length === permissions.length && permissions.every(value => target.permissions.includes(value))) return;
    const next = revision + 1;
    await tx.internalStaffAccess.update({ where: { customerId: id }, data: { active, permissions, revision: next } });
    await tx.internalStaffEvent.create({ data: { customerId: id, actorId: actor.id, reason, role: "employee", active, permissions,
      revision: next, createdAt: await databaseTime(tx) } });
  });
  return { saved: true };
}

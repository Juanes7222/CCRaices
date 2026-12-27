import { randomUUID } from "node:crypto";
import type { createPrismaClient } from "@ccraices/database/client";
import type { CustomerProfile } from "@ccraices/shared/customers";
import type { StoreTeam, TeamPermission } from "@ccraices/shared/supplier-catalog";
import { BadRequestException, ConflictException, ForbiddenException, HttpException } from "@nestjs/common";
import { z } from "zod";
import { databaseTime } from "../orders/order-state";
import { lockSupplierAccount } from "./supplier-access";

type DB = ReturnType<typeof createPrismaClient>;
type Tx = Pick<DB, "supplierMembership" | "customer" | "catalogCreator" | "teamAccountCheck" | "$queryRaw" | "$executeRaw">;
const check = z.strictObject({ email: z.string().trim().toLowerCase().max(254).pipe(z.email()) });
const keys = z.enum(["requests", "orders", "create_product", "edit_copy", "edit_details", "change_price",
  "adjust_stock", "retire_product", "review", "publish", "owner"]);
const selection = z.array(keys).min(1).max(keys.options.length).refine(items =>
  new Set(items).size === items.length && (!items.includes("owner") || items.length === 1)
  && !(items.includes("edit_copy") && items.includes("edit_details")));
const member = { id: z.uuid(), revision: z.int().positive() };
const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("invite"), checkId: z.uuid(), permissions: selection }),
  z.strictObject({ action: z.literal("edit"), ...member, permissions: selection }),
  z.strictObject({ action: z.literal("remove"), ...member, pending: z.boolean() }),
]);
const denied = () => new ForbiddenException("Solo el dueño o el creador vinculado puede administrar esta tienda.");
const unavailable = () => new ConflictException("La invitación o el acceso cambió. Actualiza el equipo.");
const validFor = 10 * 60_000;

export async function requireStoreManager(tx: Pick<Tx, "supplierMembership" | "catalogCreator">, actor: CustomerProfile) {
  if (!actor.googleConnected) throw denied();
  const [membership, creator] = await Promise.all([
    tx.supplierMembership.findFirst({
      where: { customerId: actor.id, revokedAt: null, acceptedAt: { not: null }, store: { isPublished: true } },
      select: { id: true, storeId: true, permissions: true, store: { select: { name: true } } },
    }),
    tx.catalogCreator.findUnique({ where: { customerId: actor.id } }),
  ]);
  if (!membership || (!creator && !membership.permissions.includes("owner"))) throw denied();
  return { ...membership, creator: !!creator };
}

export function readTeam(db: DB, actor: CustomerProfile): Promise<StoreTeam> {
  return db.$transaction(async tx => {
    const team = await requireStoreManager(tx, actor);
    const now = await databaseTime(tx);
    const rows = await tx.supplierMembership.findMany({
      where: { storeId: team.storeId, customerId: { not: actor.id }, revokedAt: null },
      include: { customer: { select: { name: true, email: true, catalogCreator: { select: { customerId: true } } } } },
      orderBy: { invitedAt: "desc" },
    });
    return {
      name: actor.name, email: actor.email, storeName: team.store.name, creator: team.creator,
      members: rows.map(row => ({
        id: row.id, name: row.customer.name, email: row.customer.email, revision: row.revision,
        permissions: row.permissions as TeamPermission[], expiresAt: row.expiresAt.toISOString(),
        protected: !!row.customer.catalogCreator || (!team.creator && row.permissions.includes("owner")),
        status: row.acceptedAt ? "active" as const : row.expiresAt > now ? "pending" as const : "expired" as const,
      })),
    };
  }, { isolationLevel: "RepeatableRead" });
}

export async function checkAccount(db: DB, actor: CustomerProfile, body: unknown) {
  const input = check.safeParse(body);
  if (!input.success) throw new BadRequestException("Escribe un correo válido.");
  const result = await db.$transaction(async tx => {
    await lockSupplierAccount(tx, actor.id);
    const team = await requireStoreManager(tx, actor);
    const now = await databaseTime(tx);
    const cutoff = new Date(now.getTime() - validFor);
    await tx.teamAccountCheck.deleteMany({ where: { checkedAt: { lt: cutoff } } });
    if (await tx.teamAccountCheck.count({ where: { actorId: actor.id } }) >= 15) {
      throw new HttpException("Has alcanzado el límite de consultas. Inténtalo en diez minutos.", 429);
    }
    const target = await tx.customer.findUnique({
      where: { email: input.data.email },
      select: { id: true, name: true, email: true, googleFirebaseUid: true, catalogCreator: { select: { customerId: true } } },
    });
    const receipt = await tx.teamAccountCheck.create({
      data: { actorId: actor.id, membershipId: team.id, checkedAt: now, targetId: target?.googleFirebaseUid ? target.id : null },
    });
    if (target?.id === actor.id) return { error: "Ya formas parte de este equipo." };
    if (!target?.googleFirebaseUid || target.catalogCreator) {
      return { error: "No encontramos una cuenta disponible con Google vinculado. Comprueba el correo o pide a la persona que vincule Google en Mi cuenta." };
    }
    const linked = await tx.supplierMembership.findFirst({
      where: { customerId: target.id, revokedAt: null, OR: [{ acceptedAt: { not: null } }, { expiresAt: { gt: now } }] },
    });
    if (linked) return { error: linked.storeId === team.storeId
      ? "Esta persona ya está en tu equipo o tiene una invitación pendiente."
      : "Esta cuenta no está disponible para una invitación." };
    return { name: target.name, email: target.email, checkId: receipt.id };
  });
  // Failed lookups must also count toward the limit.
  if ("error" in result) throw new BadRequestException(result.error);
  return result;
}

export async function manageTeam(db: DB, actor: CustomerProfile, body: unknown) {
  const input = command.safeParse(body);
  if (!input.success) throw new BadRequestException("Revisa la persona y los permisos seleccionados.");
  const data = input.data;
  return db.$transaction(async tx => {
    const scope = await requireStoreManager(tx, actor);
    const targetId = data.action === "invite"
      ? (await tx.teamAccountCheck.findUnique({ where: { id: data.checkId, actorId: actor.id, membershipId: scope.id } }))?.targetId
      : (await tx.supplierMembership.findUnique({ where: { id: data.id, storeId: scope.storeId } }))?.customerId;
    if (!targetId || targetId === actor.id) throw unavailable();
    for (const id of [actor.id, targetId].sort()) await lockSupplierAccount(tx, id);
    const team = await requireStoreManager(tx, actor);
    if (team.id !== scope.id) throw unavailable();
    const now = await databaseTime(tx);
    const target = await tx.customer.findUnique({
      where: { id: targetId }, select: { googleFirebaseUid: true, catalogCreator: { select: { customerId: true } } },
    });
    if (!target || target.catalogCreator || (!target.googleFirebaseUid && data.action !== "remove")) throw denied();
    const current = await tx.supplierMembership.findFirst({ where: { customerId: targetId, revokedAt: null } });
    const permissions = data.action === "remove" ? [] : data.permissions;
    if (permissions.includes("owner") && (!team.creator || data.action !== "edit")) throw denied();
    let membershipId: string;
    if (data.action === "invite") {
      const used = await tx.teamAccountCheck.updateMany({
        where: { id: data.checkId, actorId: actor.id, membershipId: team.id, targetId, usedAt: null,
          checkedAt: { gt: new Date(now.getTime() - validFor) } },
        data: { usedAt: now },
      });
      if (!used.count) throw new ConflictException("Comprueba el correo de nuevo antes de invitar.");
      if (current) {
        if (current.acceptedAt || current.expiresAt > now) throw unavailable();
        await tx.supplierMembership.update({ where: { id: current.id }, data: { revokedAt: now } });
      }
      membershipId = randomUUID();
      const expiresAt = new Date(now.getTime() + 7 * 86400_000);
      await tx.$executeRaw`
        INSERT INTO public.supplier_memberships (id, store_id, customer_id, permissions, invited_at, expires_at)
        VALUES (${membershipId}::uuid, ${team.storeId}::uuid, ${targetId}::uuid, ${permissions}::text[], ${now}, ${expiresAt})
      `;
    } else {
      if (!current || current.id !== data.id || current.storeId !== team.storeId || current.revision !== data.revision) throw unavailable();
      if (current.permissions.includes("owner") && !team.creator) throw denied();
      if (data.action === "edit" ? !current.acceptedAt : data.pending !== !current.acceptedAt) throw unavailable();
      membershipId = current.id;
      await tx.supplierMembership.update({
        where: { id: current.id },
        data: { revision: { increment: 1 }, ...(data.action === "remove" ? { revokedAt: now } : { permissions }) },
      });
    }
    const action = { invite: "team_invite", edit: "team_change", remove: "team_revoke" }[data.action];
    const details = JSON.stringify({ membershipId, previous: data.action === "invite" ? [] : current?.permissions, permissions });
    await tx.$executeRaw`
      INSERT INTO public.catalog_audit_events (id, actor_id, store_id, action, subject_id, details)
      VALUES (${randomUUID()}::uuid, ${actor.id}::uuid, ${team.storeId}::uuid, ${action}, ${targetId}::uuid, ${details}::jsonb)
    `;
    return { saved: true };
  });
}

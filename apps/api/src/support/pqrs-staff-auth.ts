import { createHash, randomBytes } from "node:crypto";
import type { PqrsStaffMember } from "@ccraices/shared/pqrs";
import {
  BadRequestException, HttpException, Injectable, UnauthorizedException,
  type CanActivate, type ExecutionContext,
} from "@nestjs/common";
import { argon2id, hash, verify } from "argon2";
import { z } from "zod";
import { CatalogDatabase } from "../catalog/catalog.database";
import { pqrsDemoClient } from "./pqrs-demo";
import { pqrsPermissions } from "./pqrs-permissions";
import type { InternalPermission } from "@ccraices/shared/internal-permissions";

export const staffEmail = z.string().trim().toLowerCase().max(254).pipe(z.email());
export const passwordOptions = { type: argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;
const credentials = z.strictObject({ email: staffEmail, password: z.string().min(1).max(128) });
const staffFields = { id: true, name: true } as const;
const minute = 60_000;

function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function sessionDigest(authorization?: string) {
  const token = /^Bearer ([0-9a-f]{64})$/.exec(authorization ?? "")?.[1];
  if (!token) throw new UnauthorizedException("Inicia sesión en la central de PQRS.");
  return digest(token);
}

@Injectable()
export class PqrsStaffAuth {
  private readonly attempts = new Map<string, { count: number; expiresAt: number }>();
  private inFlight = 0;
  private dummyHash?: Promise<string>;

  constructor(private readonly database: CatalogDatabase) {}

  async login(body: unknown) {
    const parsed = credentials.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Escribe el correo y la contraseña del personal.");
    const { email, password } = parsed.data;
    this.checkBudget(email);
    this.inFlight++;
    try {
      const db = await pqrsDemoClient(this.database);
      const staff = await db.pqrsStaff.findUnique({
        where: { email }, select: { id: true, active: true, passwordHash: true },
      });
      const encoded = staff?.passwordHash ?? await (this.dummyHash ??= hash(randomBytes(32), passwordOptions));
      if (!await verify(encoded, password) || !staff?.active) {
        throw new UnauthorizedException("El correo o la contraseña no coinciden.");
      }
      await pqrsPermissions(db, staff.id);

      const token = randomBytes(32).toString("hex");
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 8 * 60 * minute);
      await db.$transaction([
        db.pqrsStaffSession.deleteMany({ where: { staffId: staff.id, expiresAt: { lte: now } } }),
        db.pqrsStaffSession.create({ data: { staffId: staff.id, tokenDigest: digest(token), expiresAt } }),
      ]);
      this.attempts.delete(email);
      return { token, expiresAt: expiresAt.toISOString() };
    } finally {
      this.inFlight--;
    }
  }

  private checkBudget(email: string) {
    const limited = () => new HttpException("Demasiados intentos. Intenta de nuevo en un minuto.", 429);
    const now = Date.now();
    if (this.inFlight >= 4) throw limited();
    if (this.attempts.size >= 1024) {
      for (const [key, entry] of this.attempts) if (entry.expiresAt <= now) this.attempts.delete(key);
      if (this.attempts.size >= 1024) throw limited();
    }
    const previous = this.attempts.get(email);
    const entry = previous && previous.expiresAt > now ? previous : { count: 0, expiresAt: now + minute };
    if (entry.count >= 6) throw limited();
    this.attempts.set(email, { ...entry, count: entry.count + 1 });
  }

  async authenticate(authorization?: string): Promise<PqrsStaffMember & { permissions: InternalPermission[] }> {
    const tokenDigest = sessionDigest(authorization);
    const db = await pqrsDemoClient(this.database);
    const session = await db.pqrsStaffSession.findUnique({
      where: { tokenDigest, expiresAt: { gt: new Date() }, staff: { active: true } },
      select: { staff: { select: staffFields } },
    });
    if (!session) throw new UnauthorizedException("Inicia sesión con una cuenta de personal activa.");
    return { ...session.staff, permissions: await pqrsPermissions(db, session.staff.id) };
  }

  async logout(authorization?: string) {
    const tokenDigest = sessionDigest(authorization);
    const db = await pqrsDemoClient(this.database);
    await db.pqrsStaffSession.deleteMany({ where: { tokenDigest } });
  }
}

export type StaffRequest = { headers: { authorization?: string }; staff: PqrsStaffMember & { permissions: InternalPermission[] } };

@Injectable()
export class PqrsStaffGuard implements CanActivate {
  constructor(private readonly auth: PqrsStaffAuth) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<StaffRequest>();
    request.staff = await this.auth.authenticate(request.headers.authorization);
    return true;
  }
}

import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { CustomerProfile } from "@ccraices/shared/customers";
import {
  BadRequestException, ConflictException, HttpException, Injectable, ServiceUnavailableException, UnauthorizedException,
} from "@nestjs/common";
import { argon2id, hash, verify } from "argon2";
import { z } from "zod";
import { CatalogDatabase } from "../catalog/catalog.database";
import { FirebaseGoogleService } from "./firebase-google.service";

const sessionDurationMs = 7 * 24 * 60 * 60 * 1000;
const internalSessionDurationMs = 8 * 60 * 60 * 1000;
type SessionAudience = "storefront" | "internal";
const passwordOptions = { type: argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;
const profileSelect = { id: true, name: true, email: true, googleFirebaseUid: true } as const;
const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const loginSchema = z.strictObject({ email, password: z.string().min(1).max(128) });
const registerSchema = loginSchema.extend({
  name: z.string().trim().min(2).max(100).regex(/^[^\p{Cc}]+$/u),
  password: z.string().min(12).max(128),
});

function sessionDigest(authorization?: string) {
  const token = /^Bearer ([\da-f]{64})$/.exec(authorization ?? "")?.[1];
  if (!token) throw new UnauthorizedException("Inicia sesión para consultar tu cuenta.");
  return createHash("sha256").update(token).digest("hex");
}

function createSession(customerId: string, audience: SessionAudience = "storefront") {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + (audience === "internal" ? internalSessionDurationMs : sessionDurationMs));
  return {
    token,
    record: { customerId, tokenDigest: createHash("sha256").update(token).digest("hex"), expiresAt, audience },
    expiresAt: expiresAt.toISOString(),
  };
}

function profile({ id, name, email, googleFirebaseUid }: {
  id: string; name: string; email: string; googleFirebaseUid: string | null;
}): CustomerProfile {
  return { id, name, email, googleConnected: googleFirebaseUid !== null };
}

@Injectable()
export class CustomerAuthService {
  private readonly attempts = new Map<string, { count: number; expiresAt: number }>();
  private activePasswordChecks = 0;
  private dummyHash?: Promise<string>;

  constructor(private readonly database: CatalogDatabase, private readonly google: FirebaseGoogleService) {}

  private get client() {
    if (!this.database.client) throw new ServiceUnavailableException("No pudimos conectar con tu cuenta.");
    return this.database.client;
  }

  private async checkPasswordBudget<T>(key: string, operation: () => Promise<T>) {
    const now = Date.now();
    const limited = () => new HttpException("Hay demasiados intentos. Inténtalo de nuevo en un minuto.", 429);
    if (this.activePasswordChecks >= 4) throw limited();
    if (this.attempts.size >= 4096) {
      for (const [email, entry] of this.attempts) {
        if (entry.expiresAt <= now) this.attempts.delete(email);
      }
      if (this.attempts.size >= 4096) throw limited();
    }
    const previous = this.attempts.get(key);
    const entry = previous && previous.expiresAt > now ? previous : { count: 0, expiresAt: now + 60_000 };
    if (entry.count >= 6) throw limited();
    entry.count++;
    this.attempts.set(key, entry);
    this.activePasswordChecks++;
    try {
      return await operation();
    } finally {
      this.activePasswordChecks--;
    }
  }

  async register(body: unknown) {
    const input = registerSchema.safeParse(body);
    if (!input.success) throw new BadRequestException("Revisa tus datos. La contraseña debe tener entre 12 y 128 caracteres.");

    return this.checkPasswordBudget(input.data.email, async () => {
      const { name, email, password } = input.data;
      const customer = { id: randomUUID(), name, email };
      const passwordHash = await hash(password, passwordOptions);
      const session = createSession(customer.id);
      await this.client.$transaction(async tx => {
        const inserted = await tx.customer.createMany({ data: [{ ...customer, passwordHash }], skipDuplicates: true });
        if (!inserted.count) throw new ConflictException("Ya hay una cuenta con ese correo. Inicia sesión.");
        await tx.customerSession.create({ data: session.record });
      });
      return { customer: { ...customer, googleConnected: false }, token: session.token, expiresAt: session.expiresAt };
    });
  }

  async login(body: unknown) {
    const input = loginSchema.safeParse(body);
    if (!input.success) throw new BadRequestException("Escribe tu correo y contraseña.");

    return this.checkPasswordBudget(input.data.email, async () => {
      const account = await this.client.customer.findUnique({
        where: { email: input.data.email },
        select: { ...profileSelect, passwordHash: true },
      });
      const passwordHash = account?.passwordHash ?? await (this.dummyHash ??= hash(randomBytes(32), passwordOptions));
      const matches = await verify(passwordHash, input.data.password);
      if (!matches || !account?.passwordHash) throw new UnauthorizedException("El correo o la contraseña no coinciden.");
      return this.issueSession(profile(account));
    });
  }

  async loginWithGoogle(body: unknown) {
    const identity = await this.google.verify(body);
    const where = { googleFirebaseUid: identity.uid };
    const linked = await this.client.customer.findUnique({ where, select: profileSelect });
    if (linked) return this.issueSession(profile(linked));

    const customer = await this.client.$transaction(async tx => {
      await tx.customer.createMany({
        data: [{ email: identity.email, name: identity.name, googleFirebaseUid: identity.uid }],
        skipDuplicates: true,
      });
      return tx.customer.findUnique({ where, select: profileSelect });
    });
    if (!customer) {
      throw new ConflictException("Ya hay una cuenta con ese correo. Entra con tu contraseña y vincula Google en Mi cuenta.");
    }
    return this.issueSession(profile(customer));
  }

  async loginInternal(body: unknown, authorize: (customer: CustomerProfile) => Promise<void>) {
    const identity = await this.google.verify(body);
    const account = await this.client.customer.findUnique({ where: { googleFirebaseUid: identity.uid }, select: profileSelect });
    if (!account || account.email !== identity.email) throw new UnauthorizedException("Usa una cuenta de Raíces autorizada para el panel.");
    const customer = profile(account);
    await authorize(customer);
    return this.issueSession(customer, "internal");
  }

  async linkGoogle(customer: CustomerProfile, body: unknown): Promise<CustomerProfile> {
    const identity = await this.google.verify(body);
    if (identity.email !== customer.email) {
      throw new ConflictException("Elige la cuenta de Google con el mismo correo que usas en Raíces.");
    }
    try {
      await this.client.customer.updateMany({
        where: { id: customer.id, googleFirebaseUid: null },
        data: { googleFirebaseUid: identity.uid },
      });
    } catch (error) {
      if ((error as { code?: string })?.code !== "P2002") throw error;
      throw new ConflictException("Esa cuenta de Google ya está vinculada.");
    }
    const linked = await this.client.customer.findUnique({ where: { id: customer.id }, select: profileSelect });
    if (!linked || linked.googleFirebaseUid !== identity.uid) throw new ConflictException("La cuenta ya tiene otro acceso con Google.");
    return profile(linked);
  }

  private async issueSession(customer: CustomerProfile, audience: SessionAudience = "storefront") {
    const session = createSession(customer.id, audience);
    await this.client.$transaction([
      this.client.customerSession.deleteMany({ where: { customerId: customer.id, expiresAt: { lte: new Date() } } }),
      this.client.customerSession.create({ data: session.record }),
    ]);
    return { customer, token: session.token, expiresAt: session.expiresAt };
  }

  async authenticate(authorization?: string, audience: SessionAudience = "storefront"): Promise<CustomerProfile> {
    const tokenDigest = sessionDigest(authorization);
    const session = await this.client.customerSession.findUnique({
      where: { tokenDigest, audience, expiresAt: { gt: new Date() } },
      select: { customer: { select: profileSelect } },
    });
    if (!session) throw new UnauthorizedException("Tu sesión terminó. Inicia sesión de nuevo.");
    return profile(session.customer);
  }

  async logout(authorization?: string, audience: SessionAudience = "storefront") {
    await this.client.customerSession.deleteMany({ where: { tokenDigest: sessionDigest(authorization), audience } });
  }
}

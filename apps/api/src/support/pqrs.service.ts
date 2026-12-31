import { createHash, createHmac, randomBytes } from "node:crypto";
import type { PqrsLookup, PqrsOrder, PqrsReceipt, PqrsStatus } from "@ccraices/shared/pqrs";
import kinds from "@ccraices/shared/pqrs-types.json";
import {
  BadRequestException, ConflictException, Injectable, Logger,
  NotFoundException, ServiceUnavailableException, UnauthorizedException,
} from "@nestjs/common";
import { z } from "zod";
import { CatalogDatabase } from "../catalog/catalog.database";
import { CustomerAuthService } from "../customers/customer-auth.service";
import { pqrsDemoClient } from "./pqrs-demo";
import type { NewPqrsAttachment } from "./pqrs-attachments";
import { canReopen, reopenFields, reopenOrder, reopeningText, summarizeReopening } from "./pqrs-reopening";
import { pqrsSummaryFields, summarizePqrs } from "./pqrs-summary";

const singleLine = z.string().trim().regex(/^[^\p{Cc}]+$/u);
const paragraph = z.string().trim().regex(/^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+$/u);
const filing = z.strictObject({
  requestKey: z.uuidv4(),
  kind: z.string().refine(value => Object.hasOwn(kinds, value)),
  name: singleLine.min(2).max(100),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  subject: singleLine.min(4).max(120),
  description: paragraph.min(10).max(2000),
  requestedResolution: paragraph.max(400).optional(),
  orderId: z.uuid().optional(),
  orderLineId: z.uuid().optional(),
  paymentOutcome: z.enum(["approved", "rejected", "expired"]).optional(),
  acceptedDemoConditions: z.literal(true),
});

const lookup = z.strictObject({
  reference: z.string().trim().toUpperCase().regex(/^RAD-\d{1,19}$/),
  privateCode: z.string().max(64).transform(value => value.replace(/[\s-]/g, "").toUpperCase())
    .pipe(z.string().regex(/^[0-9A-F]{32}$/)),
});
const reopenRequest = lookup.extend({ requestKey: z.uuidv4(), reason: reopeningText.min(10).max(2000) });
const lookupDenied = "No encontramos una solicitud con ese radicado y código privado.";

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function lookupCriteria({ reference, privateCode }: z.output<typeof lookup>) {
  const number = BigInt(reference.slice(4));
  if (number < 1n || number > 9_223_372_036_854_775_807n) throw new NotFoundException(lookupDenied);
  return { number, codeDigest: digest(privateCode) };
}

// Only a retry holding the original request key can recover the same receipt.
function codeFor(seed: string, requestKey: string) {
  return createHmac("sha256", Buffer.from(seed, "hex")).update(requestKey)
    .digest("hex").slice(0, 32).toUpperCase();
}

@Injectable()
export class PqrsService {
  private readonly logger = new Logger(PqrsService.name);

  constructor(private readonly database: CatalogDatabase, private readonly accounts: CustomerAuthService) {}

  async orders(customerId: string): Promise<PqrsOrder[]> {
    const client = await pqrsDemoClient(this.database);
    const rows = await client.orderConfirmation.findMany({
      where: { customerId },
      orderBy: [{ order: { createdAt: "desc" } }, { orderId: "desc" }],
      select: {
        orderId: true, storeNameSnapshot: true,
        shippingQuote: { select: { storeSlug: true, subtotalCop: true, freightCop: true } },
        fulfillmentEvents: { where: { stage: "delivered" }, select: { stage: true } },
        simulatedPayments: { orderBy: { createdAt: "desc" }, select: { outcome: true, createdAt: true } },
        order: { select: {
          createdAt: true,
          lines: {
            orderBy: [{ skuSnapshot: "asc" }, { id: "asc" }],
            select: { id: true, nameSnapshot: true, variantSnapshot: true, skuSnapshot: true },
          },
        } },
      },
    });
    return rows.map(({ orderId, storeNameSnapshot, order, shippingQuote, simulatedPayments, fulfillmentEvents }) => ({
      id: orderId,
      storeName: storeNameSnapshot ?? shippingQuote.storeSlug,
      createdAt: order.createdAt.toISOString(),
      totalCop: shippingQuote.subtotalCop.plus(shippingQuote.freightCop).toNumber(),
      delivered: fulfillmentEvents.length > 0,
      products: order.lines.map(line => ({
        id: line.id, name: line.nameSnapshot, variant: line.variantSnapshot, sku: line.skuSnapshot,
      })),
      payments: simulatedPayments.map(({ outcome, createdAt }) => ({ outcome, createdAt: createdAt.toISOString() })),
    }));
  }

  async file(body: unknown, authorization?: string, attachments: NewPqrsAttachment[] = []): Promise<PqrsReceipt> {
    const parsed = filing.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Revisa los campos y acepta las condiciones de la demostración.");
    const { requestKey, orderId, orderLineId, paymentOutcome, acceptedDemoConditions, requestedResolution, ...form } = parsed.data;
    const customer = authorization ? await this.accounts.authenticate(authorization) : null;
    if ((orderId || orderLineId || paymentOutcome) && !customer) throw new UnauthorizedException("Inicia sesión para asociar un pedido.");
    if ((!orderId && (orderLineId || paymentOutcome)) || (orderLineId && paymentOutcome)) {
      throw new BadRequestException("Elige un producto o un pago de tu pedido.");
    }

    try {
      const client = await pqrsDemoClient(this.database);
      const requestDigest = digest(requestKey);
      if (orderId && customer) {
        const owned = await client.orderConfirmation.findUnique({
          where: { orderId, customerId: customer.id },
          select: {
            order: { select: { lines: { select: { id: true } } } },
            simulatedPayments: { select: { outcome: true } },
            fulfillmentEvents: { where: { stage: "delivered" }, select: { stage: true } },
          },
        });
        if (!owned) throw new BadRequestException("Elige un pedido de tu cuenta.");
        const productIssue = ["product_report", "warranty", "return"].includes(form.kind);
        if ((productIssue && !orderLineId) || (orderLineId && (form.kind === "payment_issue"
          || !owned.order.lines.some(line => line.id === orderLineId)))) {
          throw new BadRequestException("Elige un producto de ese pedido.");
        }
        if (paymentOutcome && (productIssue || !owned.simulatedPayments.some(payment => payment.outcome === paymentOutcome))) {
          throw new BadRequestException("Elige un pago de ese pedido.");
        }
        const needsDelivery = form.kind === "return" && !owned.fulfillmentEvents.length;
        const needsPayment = form.kind === "payment_issue" && !paymentOutcome && owned.simulatedPayments.length > 0;
        if (needsDelivery || needsPayment) {
          // Previously filed cases can still recover their original receipt on an exact retry.
          const retry = await client.pqrsCase.findUnique({
            where: { requestDigest, customerId: customer.id, orderId, kind: form.kind }, select: { id: true },
          });
          if (!retry) {
            if (needsDelivery) throw new ConflictException("Puedes solicitar la devolución desde un pedido entregado.");
            throw new BadRequestException("Elige un intento de pago de ese pedido.");
          }
        }
      }

      const details = {
        ...form,
        customerId: customer?.id ?? null,
        orderId: orderId ?? null,
        orderLineId: orderLineId ?? null,
        paymentOutcome: paymentOutcome ?? null,
        requestedResolution: requestedResolution ?? null,
      };
      const codeSeed = randomBytes(32).toString("hex");
      const saved = await client.$transaction(async tx => {
        const inserted = await tx.pqrsCase.createMany({
          data: { ...details, requestDigest, codeSeed, codeDigest: digest(codeFor(codeSeed, requestKey)),
            consentVersion: "pqrs-demo-v1" },
          skipDuplicates: true,
        });
        const existing = await tx.pqrsCase.findUnique({
          where: { requestDigest, ...details },
          select: {
            ...pqrsSummaryFields, id: true, codeSeed: true,
            attachments: { orderBy: { position: "asc" }, select: { digest: true, name: true } },
          },
        });
        if (!existing) throw new ConflictException("La radicación anterior tiene otros datos. Usa los datos originales para reintentar.");
        if (inserted.count && attachments.length) {
          await tx.pqrsAttachment.createMany({ data: attachments.map(file => ({ ...file, caseId: existing.id })) });
        }
        if (!inserted.count && (existing.attachments.length !== attachments.length
          || attachments.some((file, index) => {
            const previous = existing.attachments[index];
            return previous.digest !== file.digest || previous.name !== file.name;
          }))) {
          throw new ConflictException("La radicación anterior tiene otros adjuntos. Usa los archivos originales para reintentar.");
        }
        return existing;
      });
      const code = codeFor(saved.codeSeed, requestKey);
      return { ...summarizePqrs(saved), privateCode: code.match(/.{4}/g)!.join("-") };
    } catch (error) {
      if (error instanceof BadRequestException || error instanceof ConflictException
        || error instanceof ServiceUnavailableException) throw error;
      this.logger.error("No se pudo radicar una PQRS.");
      throw new ServiceUnavailableException("No pudimos radicar la solicitud. Puedes reintentar.");
    }
  }

  async consult(body: unknown): Promise<PqrsLookup> {
    const parsed = lookup.safeParse(body);
    if (!parsed.success) throw new NotFoundException(lookupDenied);

    const client = await pqrsDemoClient(this.database);
    const row = await client.pqrsCase.findUnique({
      where: lookupCriteria(parsed.data),
      select: {
        ...pqrsSummaryFields,
        activities: {
          where: { response: { not: null } },
          orderBy: { revision: "desc" },
          select: { response: true, createdAt: true },
        },
        reopenRequests: { orderBy: [...reopenOrder], select: reopenFields },
      },
    });
    if (!row) throw new NotFoundException(lookupDenied);
    return {
      ...summarizePqrs(row),
      responses: row.activities.flatMap(({ response, createdAt }) =>
        response === null ? [] : [{ text: response, publishedAt: createdAt.toISOString() }]),
      canRequestReopening: canReopen(row.status) && row.reopenRequests.every(request => request.decision !== null),
      reopenRequests: row.reopenRequests.map(summarizeReopening),
    };
  }

  async requestReopening(body: unknown): Promise<PqrsLookup> {
    const parsed = reopenRequest.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Revisa el radicado, el código privado y el motivo de la reapertura.");
    const { requestKey, reason, ...credentials } = parsed.data;
    const { number, codeDigest } = lookupCriteria(credentials);
    const db = await pqrsDemoClient(this.database);
    await db.$transaction(async tx => {
      const [current] = await tx.$queryRaw<{ id: string; status: PqrsStatus }[]>`
        SELECT id, status FROM pqrs_cases
        WHERE reference_number = ${number} AND code_digest = ${codeDigest}
        FOR UPDATE
      `;
      if (!current) throw new NotFoundException(lookupDenied);
      const caseId = current.id;
      const saved = await tx.pqrsReopenRequest.findUnique({
        where: { caseId_requestKey: { caseId, requestKey } }, select: { reason: true },
      });
      if (saved) {
        if (saved.reason === reason) return;
        throw new ConflictException("Ese envío ya se guardó con otro motivo. Vuelve a consultar el expediente.");
      }
      if (!canReopen(current.status)) throw new ConflictException("Solo puedes solicitar la reapertura de un caso resuelto o cerrado.");
      const pending = await tx.pqrsReopenRequest.findFirst({
        where: { caseId, decision: null }, select: { id: true },
      });
      if (pending) throw new ConflictException("El equipo ya tiene una solicitud de reapertura pendiente para este caso.");
      await tx.pqrsReopenRequest.create({ data: { caseId, requestKey, reason } });
    }, { isolationLevel: "ReadCommitted" });
    return this.consult(credentials);
  }
}

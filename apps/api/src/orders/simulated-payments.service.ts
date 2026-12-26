import type { SimulatedPaymentResult } from "@ccraices/shared/orders";
import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { z } from "zod";
import { CatalogDatabase } from "../catalog/catalog.database";
import { databaseTime, lockStoreCheckout, orderStatus, paymentStatus } from "./order-state";

const bodySchema = z.strictObject({ outcome: z.enum(["approved", "rejected", "expired"]) });

@Injectable()
export class SimulatedPaymentsService {
  constructor(private readonly database: CatalogDatabase) {}

  async simulate(customerId: string, id: string, body: unknown): Promise<SimulatedPaymentResult> {
    if (!z.uuid().safeParse(id).success) throw new NotFoundException("Pedido no encontrado.");
    const request = bodySchema.safeParse(body);
    if (!request.success) throw new BadRequestException("Selecciona un resultado para el pago simulado.");
    const client = this.database.client;
    if (!client) throw new ServiceUnavailableException("El pago simulado no está disponible.");

    try {
      return await client.$transaction(async tx => {
        const [order] = await tx.$queryRaw<{ store: string; stockHoldUntil: Date }[]>`
          SELECT sq.store_slug AS store, oc.stock_hold_until AS "stockHoldUntil"
          FROM public.order_confirmations AS oc
          JOIN public.shipping_quotes AS sq ON sq.id = oc.shipping_quote_id
          WHERE oc.order_id = ${id}::uuid AND oc.customer_id = ${customerId}::uuid
            AND current_database() = 'ccraices_demo'
        `;
        if (!order) throw new NotFoundException("Pedido no encontrado.");

        await lockStoreCheckout(tx, order.store);
        const now = await databaseTime(tx);
        const payments = await tx.simulatedPayment.findMany({ where: { orderId: id }, select: { outcome: true } });
        const status = orderStatus(order.stockHoldUntil, payments, now);
        if (status === "payment_approved" || status === "expired") return { status };

        const { outcome } = request.data;
        if (!payments.some(payment => payment.outcome === outcome)) {
          await tx.simulatedPayment.create({ data: { orderId: id, outcome, createdAt: now } });
        }
        return { status: paymentStatus[outcome] };
      }, { isolationLevel: "ReadCommitted" });
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new ServiceUnavailableException("No pudimos completar el pago simulado. Puedes reintentar.");
    }
  }
}

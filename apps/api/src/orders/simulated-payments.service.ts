import type { SimulatedPaymentResult } from "@ccraices/shared/orders";
import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { z } from "zod";
import { CatalogDatabase } from "../catalog/catalog.database";
import { isActiveReservation, lockCustomerReservation, paymentStatus } from "./order-state";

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
        const { reservation, now, status } = await lockCustomerReservation(tx, customerId, id);
        if (!isActiveReservation(status)) return { status };

        const { outcome } = request.data;
        if (!reservation.simulatedPayments.some(payment => payment.outcome === outcome)) {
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

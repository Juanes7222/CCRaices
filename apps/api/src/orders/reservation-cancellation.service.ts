import type { CancelReservationResult } from "@ccraices/shared/orders";
import { ConflictException, HttpException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { z } from "zod";
import { CatalogDatabase } from "../catalog/catalog.database";
import { lockCustomerReservation } from "./order-state";

@Injectable()
export class ReservationCancellationService {
  private readonly logger = new Logger(ReservationCancellationService.name);

  constructor(private readonly database: CatalogDatabase) {}

  async cancel(customerId: string, orderId: string): Promise<CancelReservationResult> {
    if (!z.uuid().safeParse(orderId).success) throw new NotFoundException("Pedido no encontrado.");
    const client = this.database.client;
    if (!client) throw new ServiceUnavailableException("La cancelación no está disponible.");

    try {
      return await client.$transaction(async tx => {
        const { now, status } = await lockCustomerReservation(tx, customerId, orderId);
        if (status === "payment_approved") {
          throw new ConflictException("El pago ya fue aprobado. Solicita la cancelación en Atención al cliente.");
        }
        if (status === "expired") throw new ConflictException("La reserva ya venció y liberó las unidades.");
        if (status !== "cancelled") {
          await tx.orderCancellation.create({ data: { orderId, createdAt: now } });
        }
        return { status: "cancelled" };
      }, { isolationLevel: "ReadCommitted" });
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error("No se pudo cancelar la reserva.", error instanceof Error ? error.name : undefined);
      throw new ServiceUnavailableException("No pudimos cancelar la reserva. Puedes reintentar.");
    }
  }
}

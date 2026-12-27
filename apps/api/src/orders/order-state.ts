import type { ActiveReservationStatus, OrderStatus, SimulatedPaymentOutcome } from "@ccraices/shared/orders";
import { NotFoundException } from "@nestjs/common";
import type { CatalogDatabase } from "../catalog/catalog.database";

type Query = Pick<NonNullable<CatalogDatabase["client"]>, "$queryRaw">;
type ReservationReader = Query & Pick<NonNullable<CatalogDatabase["client"]>, "orderConfirmation">;

export const reservationFields = {
  stockHoldUntil: true,
  simulatedPayments: { select: { outcome: true } },
  cancellation: { select: { createdAt: true } },
} as const;

export const paymentStatus = {
  approved: "payment_approved",
  rejected: "payment_rejected",
  expired: "expired",
} as const satisfies Record<SimulatedPaymentOutcome, OrderStatus>;

export function orderStatus(reservation: {
  stockHoldUntil: Date;
  simulatedPayments: readonly { outcome: SimulatedPaymentOutcome }[];
  cancellation: { createdAt: Date } | null;
}, now: Date): OrderStatus {
  if (reservation.cancellation) return "cancelled";
  if (reservation.simulatedPayments.some(payment => payment.outcome === "approved")) return "payment_approved";
  if (reservation.stockHoldUntil <= now || reservation.simulatedPayments.some(payment => payment.outcome === "expired")) return "expired";
  if (reservation.simulatedPayments.some(payment => payment.outcome === "rejected")) return "payment_rejected";
  return "pending_payment";
}

export function isActiveReservation(status: OrderStatus): status is ActiveReservationStatus {
  return status === "pending_payment" || status === "payment_rejected";
}

export async function lockCustomerReservation(tx: ReservationReader, customerId: string, orderId: string) {
  const [order] = await tx.$queryRaw<{ store: string }[]>`
    SELECT sq.store_slug AS store
    FROM public.order_confirmations AS oc
    JOIN public.shipping_quotes AS sq ON sq.id = oc.shipping_quote_id
    WHERE oc.order_id = ${orderId}::uuid AND oc.customer_id = ${customerId}::uuid
      AND current_database() = 'ccraices_demo'
  `;
  if (!order) throw new NotFoundException("Pedido no encontrado.");

  await lockStoreCheckout(tx, order.store);
  const reservation = await tx.orderConfirmation.findUnique({
    where: { orderId, customerId }, select: reservationFields,
  });
  if (!reservation) throw new NotFoundException("Pedido no encontrado.");
  const now = await databaseTime(tx);
  return { reservation, now, status: orderStatus(reservation, now) };
}

// Serialize changes to reservations within each demo store. Read committed
// transactions see the previous operation's result after acquiring the lock.
export async function lockStoreCheckout(tx: Query, store: string) {
  await tx.$queryRaw`
    SELECT pg_advisory_xact_lock(hashtextextended(${"raices:demo-checkout:" + store}, 0))::text
  `;
}

export async function databaseTime(tx: Query): Promise<Date> {
  const [row] = await tx.$queryRaw<{ now: Date }[]>`SELECT statement_timestamp() AS now`;
  return row.now;
}

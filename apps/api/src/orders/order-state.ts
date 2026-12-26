import type { OrderStatus, SimulatedPaymentOutcome } from "@ccraices/shared/orders";
import type { CatalogDatabase } from "../catalog/catalog.database";

type Query = Pick<NonNullable<CatalogDatabase["client"]>, "$queryRaw">;

export const paymentStatus = {
  approved: "payment_approved",
  rejected: "payment_rejected",
  expired: "expired",
} as const satisfies Record<SimulatedPaymentOutcome, OrderStatus>;

export function orderStatus(
  stockHoldUntil: Date,
  payments: readonly { outcome: SimulatedPaymentOutcome }[],
  now: Date,
): OrderStatus {
  if (payments.some(payment => payment.outcome === "approved")) return "payment_approved";
  if (stockHoldUntil <= now || payments.some(payment => payment.outcome === "expired")) return "expired";
  if (payments.some(payment => payment.outcome === "rejected")) return "payment_rejected";
  return "pending_payment";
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

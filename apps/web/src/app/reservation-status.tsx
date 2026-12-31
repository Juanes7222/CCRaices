"use client";

import { useEffect, useState } from "react";
import type { OrderReceipt } from "@ccraices/shared/orders";

type OrderTiming = Pick<OrderReceipt, "status" | "stockHoldUntil">;

export const reservationLabels = {
  pending_payment: "Pendiente de pago",
  payment_approved: "Pago simulado aprobado",
  payment_rejected: "Pago simulado rechazado",
  expired: "Reserva vencida",
  cancelled: "Cancelado",
};

export function useOrderStatus({ status, stockHoldUntil }: OrderTiming) {
  const [elapsed, setElapsed] = useState(false);
  useEffect(() => {
    if (status !== "pending_payment" && status !== "payment_rejected") return;
    const remaining = Date.parse(stockHoldUntil) - Date.now();
    const timer = window.setTimeout(() => setElapsed(true), Math.max(0, remaining));
    return () => window.clearTimeout(timer);
  }, [status, stockHoldUntil]);

  return elapsed && (status === "pending_payment" || status === "payment_rejected") ? "expired" : status;
}

export function ReservationStatus(order: OrderTiming) {
  const status = useOrderStatus(order);
  return <span className="order-status" data-status={status} aria-live="polite">{reservationLabels[status]}</span>;
}

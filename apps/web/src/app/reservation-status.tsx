"use client";

import { useEffect, useState } from "react";
import type { OrderReceipt } from "@ccraices/shared/orders";

export function ReservationStatus({ status, stockHoldUntil }: Pick<OrderReceipt, "status" | "stockHoldUntil">) {
  const [elapsed, setElapsed] = useState(false);
  useEffect(() => {
    const remaining = Date.parse(stockHoldUntil) - Date.now();
    const timer = window.setTimeout(() => setElapsed(true), Math.max(0, remaining));
    return () => window.clearTimeout(timer);
  }, [stockHoldUntil]);

  const expired = status === "expired" || elapsed;
  return <span className="order-status" data-expired={expired}>{expired ? "Reserva vencida" : "Reserva activa"}</span>;
}

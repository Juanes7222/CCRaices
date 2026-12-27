import type { SimulatedPaymentOutcome } from "./orders";

export interface PqrsOrder {
  id: string;
  storeName: string;
  createdAt: string;
  totalCop: number;
  products: { id: string; name: string; variant: string | null; sku: string }[];
  payments: { outcome: SimulatedPaymentOutcome; createdAt: string }[];
}

export type PqrsStatus = "filed" | "in_review" | "resolved" | "closed";

export interface PqrsSummary {
  reference: string;
  status: PqrsStatus;
  createdAt: string;
}

export interface PqrsReceipt extends PqrsSummary {
  privateCode: string;
}

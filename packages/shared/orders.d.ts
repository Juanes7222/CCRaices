import type { Carrier, ShippingQuote } from "./shipping";

export interface ConfirmOrderRequest {
  quoteId: string;
  addressLine: string;
  addressDetails?: string;
  acceptedDemoConditions: true;
}

export interface OrderReceipt {
  id: string;
  storeId: string;
  subtotalCop: number;
  freightCop: number;
  totalCop: number;
  stockHoldUntil: string;
  status: "pending_payment" | "expired";
}

export type ConfirmOrderResult =
  | { order: OrderReceipt }
  | { quote: ShippingQuote; notice: string };

export interface OrderSummary extends OrderReceipt {
  storeName: string;
  createdAt: string;
}

export interface OrderDetail extends OrderSummary {
  addressLine: string;
  addressDetails: string | null;
  department: string;
  municipality: string;
  carrier: Carrier;
  lines: {
    sku: string;
    name: string;
    variant: string | null;
    price: number;
    count: number;
  }[];
}

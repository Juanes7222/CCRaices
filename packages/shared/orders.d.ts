import type { Carrier, ShippingQuote } from "./shipping";

export interface ConfirmOrderRequest {
  quoteId: string;
  addressLine: string;
  addressDetails?: string;
  saveAddress?: boolean;
  acceptedDemoConditions: true;
}

export interface OrderReceipt {
  id: string;
  storeId: string;
  subtotalCop: number;
  freightCop: number;
  totalCop: number;
  stockHoldUntil: string;
  status: OrderStatus;
}

export type OrderStatus = "pending_payment" | "payment_approved" | "payment_rejected" | "expired" | "cancelled";
export type ActiveReservationStatus = Extract<OrderStatus, "pending_payment" | "payment_rejected">;

export interface CancelReservationResult {
  status: "cancelled";
}
export type SimulatedPaymentOutcome = "approved" | "rejected" | "expired";

export interface SimulatedPaymentResult {
  status: Exclude<OrderStatus, "pending_payment">;
}

export type ConfirmOrderResult =
  | { order: OrderReceipt }
  | { quote: ShippingQuote; notice: string };

export interface OrderSummary extends OrderReceipt {
  storeName: string;
  createdAt: string;
  fulfillmentStatus: FulfillmentStage | null;
}

export interface OrderDetail extends OrderSummary {
  addressLine: string;
  addressDetails: string | null;
  department: string;
  municipality: string;
  carrier: Carrier;
  fulfillmentEvents: FulfillmentEvent[];
  lines: {
    sku: string;
    name: string;
    variant: string | null;
    price: number;
    count: number;
  }[];
}

export type FulfillmentStage = "preparing" | "ready" | "shipped";
export type FulfillmentStatus = FulfillmentStage | "awaiting_preparation";

export interface FulfillmentEvent {
  stage: FulfillmentStage;
  createdAt: string;
  shipment: { carrier: Carrier; trackingNumber: string; trackingUrl: string } | null;
}

export interface SupplierOrderSummary {
  id: string;
  createdAt: string;
  fulfillmentStatus: FulfillmentStatus;
  subtotalCop: number;
}

export type SupplierOrderCounts = Record<Exclude<FulfillmentStatus, "shipped">, number>;

export interface SupplierOrders {
  storeName: string;
  storeSlug: string;
  page: number;
  hasMore: boolean;
  orders: SupplierOrderSummary[];
}

export interface SupplierOrderDetail extends SupplierOrderSummary {
  storeName: string;
  addressLine: string;
  addressDetails: string | null;
  department: string;
  municipality: string;
  carrier: Carrier;
  lines: OrderDetail["lines"];
  fulfillmentEvents: FulfillmentEvent[];
}

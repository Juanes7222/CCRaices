import type { Carrier } from "./shipping";
import type { PqrsReturnDecision, PqrsReturnProgress, PqrsSummary } from "./pqrs";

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
  | { notice: string };

export interface OrderSummary extends OrderReceipt {
  storeName: string;
  createdAt: string;
  fulfillmentStatus: FulfillmentStage | null;
  latestShipmentUpdate: string | null;
}

export interface OrderListItem extends OrderSummary {
  firstProduct: Pick<OrderLineSnapshot, "sku" | "name" | "count"> | null;
  productCount: number;
}

export interface OrderDetail extends OrderSummary {
  addressLine: string;
  addressDetails: string | null;
  department: string;
  municipality: string;
  carrier: Carrier;
  carrierReference?: string;
  fulfillmentEvents: FulfillmentEvent[];
  lines: (OrderLineSnapshot & { id: string })[];
  returnRequests: OrderReturnRequest[];
}

interface OrderLineSnapshot {
  sku: string;
  name: string;
  variant: string | null;
  price: number;
  count: number;
}

export interface OrderReturnRequest extends PqrsSummary {
  id: string;
  orderLineId: string | null;
  response: string | null;
  decision: PqrsReturnDecision | null;
  progress: PqrsReturnProgress;
}

export type FulfillmentStage = "preparing" | "ready" | "shipped" | "delivered";
export type FulfillmentStatus = FulfillmentStage | "awaiting_preparation";

export interface ShipmentUpdate {
  id: string;
  note: string;
  createdAt: string;
}

export interface OrderNotification {
  id: string;
  orderId: string;
  storeName: string;
  kind: "shipped" | "update" | "delivered" | "return_approved" | "return_rejected";
  note: string | null;
  createdAt: string;
  readAt: string | null;
}

export interface OrderNotifications {
  entries: OrderNotification[];
  hasMore: boolean;
}

export interface OrderNotificationCount {
  unread: number;
}

export interface FulfillmentEvent {
  stage: FulfillmentStage;
  createdAt: string;
  shipment: { carrier: Carrier; trackingNumber: string; trackingUrl: string } | null;
  shipmentUpdates?: ShipmentUpdate[];
}

export interface SupplierOrderSummary {
  id: string;
  createdAt: string;
  fulfillmentStatus: FulfillmentStatus;
  subtotalCop: number;
}

export type SupplierOrderCounts = Record<Exclude<FulfillmentStatus, "shipped" | "delivered">, number>;

export interface SupplierOrders {
  storeName: string;
  storeSlug: string;
  page: number;
  hasMore: boolean;
  orders: SupplierOrderSummary[];
}

export type ShipmentFileKind = "carrier_receipt" | "delivery_evidence";

export interface ShipmentFile {
  name: string;
  createdAt: string;
}

export interface SupplierOrderDetail extends SupplierOrderSummary {
  storeName: string;
  addressLine: string;
  addressDetails: string | null;
  department: string;
  municipality: string;
  carrier: Carrier;
  lines: OrderLineSnapshot[];
  fulfillmentEvents: FulfillmentEvent[];
  returnRequests: SupplierOrderReturn[];
  shipmentRecords: {
    actualCostCop: number | null;
    actualCostRecordedAt: string | null;
    carrierReceipt: ShipmentFile | null;
    deliveryEvidence: ShipmentFile | null;
  };
}

export interface SupplierOrderReturn extends PqrsSummary {
  product: string;
  outcome: PqrsReturnDecision["outcome"] | null;
  decidedAt: string | null;
  receivedAt: string | null;
  refundedAt: string | null;
}

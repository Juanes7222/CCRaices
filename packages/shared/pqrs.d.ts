import type { OrderStatus, SimulatedPaymentOutcome } from "./orders";

export interface PqrsOrder {
  id: string;
  storeName: string;
  createdAt: string;
  totalCop: number;
  delivered: boolean;
  products: { id: string; name: string; variant: string | null; sku: string }[];
  payments: { outcome: SimulatedPaymentOutcome; createdAt: string }[];
}

export type PqrsStatus = "filed" | "in_review" | "responded" | "resolved" | "closed";
export type PqrsPriority = "low" | "normal" | "high" | "critical";
export type PqrsReturnOutcome = "approved" | "rejected";
export type PqrsReturnStep = "received" | "refunded";

export interface PqrsReturnProgress {
  receivedAt: string | null;
  refund: { confirmedAt: string; receiptName: string } | null;
}

export interface PqrsReturnDecision {
  outcome: PqrsReturnOutcome;
  reason: string;
  decidedAt: string;
}

export interface PqrsReturnReview {
  canDecide: boolean;
  decision: (PqrsReturnDecision & { actor: string }) | null;
  progress: PqrsReturnProgress;
  nextStep: PqrsReturnStep | null;
}

export interface PqrsStaffMember {
  id: string;
  name: string;
}

export interface PqrsInboxItem extends PqrsSummary {
  id: string;
  ticket: string;
  kind: string;
  subject: string;
  priority: PqrsPriority;
  assignee: PqrsStaffMember | null;
  pendingReopening: boolean;
}

export interface PqrsInbox {
  cases: PqrsInboxItem[];
  staff: PqrsStaffMember[];
  page: number;
  hasMore: boolean;
}

export interface PqrsCaseDetail extends PqrsInboxItem {
  permissions: import("./internal-permissions").InternalPermission[];
  revision: number;
  name: string;
  email: string;
  description: string;
  requestedResolution: string | null;
  attachments: PqrsAttachment[];
  returnReview: PqrsReturnReview | null;
  reopenRequests: (PqrsReopenRequest & { id: string; decidedBy: string | null })[];
  order: {
    id: string;
    store: string;
    createdAt: string;
    totalCop: number;
    status: OrderStatus;
    stockHoldUntil: string;
    items: { name: string; variant: string | null; sku: string; count: number }[];
    product: string | null;
    payment: SimulatedPaymentOutcome | null;
  } | null;
  staff: PqrsStaffMember[];
  activities: {
    id: string;
    actorName: string;
    previousStatus: PqrsStatus;
    status: PqrsStatus;
    previousPriority: PqrsPriority;
    priority: PqrsPriority;
    previousAssignee: string | null;
    assignee: string | null;
    note: string;
    response: string | null;
    createdAt: string;
  }[];
}

export interface PqrsAttachment {
  id: string;
  name: string;
  byteSize: number;
}

export interface PqrsSummary {
  reference: string;
  status: PqrsStatus;
  createdAt: string;
}

export interface PqrsReceipt extends PqrsSummary {
  privateCode: string;
}

export interface PqrsLookup extends PqrsSummary {
  responses: { text: string; publishedAt: string }[];
  canRequestReopening: boolean;
  reopenRequests: PqrsReopenRequest[];
}

export interface PqrsReopenRequest {
  reason: string;
  requestedAt: string;
  decision: { outcome: "reopened" | "declined"; response: string; decidedAt: string } | null;
}

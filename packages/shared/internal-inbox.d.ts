import type { PqrsPriority, PqrsReturnOutcome, PqrsReturnReview, PqrsStatus } from "./pqrs";
import type { SupplierApplicationStatus } from "./suppliers";
import type { CatalogQueueStatus, CatalogRequestKind } from "./supplier-catalog";
import type { InternalRole } from "./internal-permissions";

export type InboxSource = "pqrs" | "application" | "catalog" | "internal";
export type DeadlineAlert = "overdue" | "soon";
export type InternalRequestWorkAction = "schedule" | "execute" | "verify";
export type CaseAction = "assign" | "escalate" | "deadline" | "authorize" | InternalRequestWorkAction;
export type InternalRequestOutcome = "approved" | "rejected";
export type InternalRequestStatus = "filed" | "pending_authorization" | InternalRequestOutcome | "scheduled" | "executed" | "verified";
export interface CaseResponsible {
  id: string;
  name: string;
}

interface InboxEntry<TDate> {
  id: string;
  reference: string;
  subject: string;
  context: string | null;
  createdAt: TDate;
  responsible: string | null;
  escalated: boolean;
  dueAt: TDate | null;
  alert: DeadlineAlert | null;
  returnOrder?: string | null;
  returnProduct?: string | null;
  returnStore?: string | null;
  returnStage?: "review" | "rejected" | "received" | "approved" | "refunded" | null;
}

export type InternalInboxEntry<TDate = string> = InboxEntry<TDate> & (
  | { source: "pqrs"; status: PqrsStatus; ticket: string; kind: string; priority: PqrsPriority; pendingReopening: boolean }
  | { source: "application"; status: SupplierApplicationStatus; ticket: null; kind: null; priority: null; pendingReopening: false }
  | { source: "catalog"; status: CatalogQueueStatus | "applied"; ticket: null; kind: CatalogRequestKind; priority: null; pendingReopening: false }
  | { source: "internal"; status: InternalRequestStatus; ticket: string; kind: string; priority: null; pendingReopening: false }
);

export interface InternalInbox {
  entries: InternalInboxEntry[];
  canReadPqrs: boolean;
  pqrsRestriction: "permission" | "profile" | null;
  counts: { all: number; returns: number; overdue: number; soon: number; escalated: number };
  sources: InboxSource[];
  hasMore: boolean;
  canFileInternalRequest: boolean;
}

interface PqrsActivityState {
  status: PqrsStatus;
  priority: PqrsPriority;
  assignee: string | null;
}

export type CaseChange =
  | { action: "assign"; previous: CaseResponsible | null; next: CaseResponsible | null }
  | { action: "escalate"; previous: boolean; next: boolean }
  | { action: "deadline"; previous: string | null; next: string | null }
  | { action: "authorize"; next: InternalRequestOutcome; actorRole: "a1" | "a2" }
  | { action: InternalRequestWorkAction; previous: "approved" | "scheduled" | "executed";
      scheduledAt: string | null; actorRole: InternalRole; evidence: CaseEvidence[] }
  | { action: "pqrs_activity"; previous: PqrsActivityState; next: PqrsActivityState; returnOutcome?: PqrsReturnOutcome };

export type CaseEvent = CaseChange & { id: string; actor: string; reason: string; createdAt: string };

export interface InternalCaseDetail {
  entry: InternalInboxEntry;
  revision: number;
  pqrsRevision: number | null;
  responsibleId: string | null;
  actions: CaseAction[];
  candidates: CaseResponsible[];
  events: CaseEvent[];
  canAttachWorkEvidence?: boolean;
  returnReview?: PqrsReturnReview | null;
  returnSubmission?: {
    name: string;
    description: string;
    orderId: string | null;
    store: string | null;
    product: string | null;
    attachments: CaseEvidence[];
  };
  filing?: {
    type: InternalRequestType;
    description: string;
    requester: string;
    filer: string;
    createdAt: string;
    evidence: CaseEvidence[];
  };
}

export interface CaseEvidence {
  id: string;
  name: string;
  byteSize: number;
}

export interface InternalRequestType {
  code: string;
  name: string;
  category: { code: string; name: string; requiresAdminApproval: boolean };
}

export interface InternalRequestOptions {
  types: InternalRequestType[];
  canAttach: boolean;
}

import type { PqrsPriority, PqrsStatus } from "./pqrs";
import type { SupplierApplicationStatus } from "./suppliers";
import type { CatalogQueueStatus, CatalogRequestKind } from "./supplier-catalog";

export type InboxSource = "pqrs" | "application" | "catalog" | "internal";
export type DeadlineAlert = "overdue" | "soon";
export type CaseAction = "assign" | "escalate" | "deadline" | "authorize";
export type InternalRequestOutcome = "approved" | "rejected";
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
}

export type InternalInboxEntry<TDate = string> = InboxEntry<TDate> & (
  | { source: "pqrs"; status: PqrsStatus; ticket: string; kind: string; priority: PqrsPriority; pendingReopening: boolean }
  | { source: "application"; status: SupplierApplicationStatus; ticket: null; kind: null; priority: null; pendingReopening: false }
  | { source: "catalog"; status: CatalogQueueStatus | "applied"; ticket: null; kind: CatalogRequestKind; priority: null; pendingReopening: false }
  | { source: "internal"; status: "filed" | "pending_authorization" | InternalRequestOutcome; ticket: string; kind: string; priority: null; pendingReopening: false }
);

export interface InternalInbox {
  entries: InternalInboxEntry[];
  canReadPqrs: boolean;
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
  | { action: "pqrs_activity"; previous: PqrsActivityState; next: PqrsActivityState };

export type CaseEvent = CaseChange & { id: string; actor: string; reason: string; createdAt: string };

export interface InternalCaseDetail {
  entry: InternalInboxEntry;
  revision: number;
  pqrsRevision: number | null;
  responsibleId: string | null;
  actions: CaseAction[];
  candidates: CaseResponsible[];
  events: CaseEvent[];
  filing?: {
    type: InternalRequestType;
    description: string;
    requester: string;
    filer: string;
    createdAt: string;
    evidence: { id: string; name: string; byteSize: number }[];
  };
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

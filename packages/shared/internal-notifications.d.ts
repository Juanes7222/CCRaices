import type { InboxSource } from "./internal-inbox";

export interface CaseNotification<TDate = string> {
  id: string;
  source: InboxSource;
  caseId: string;
  reference: string;
  subject: string;
  kind: "assigned" | "escalated" | "due_soon";
  createdAt: TDate;
  dueAt: TDate | null;
  readAt: TDate | null;
}

export interface InternalNotifications {
  entries: CaseNotification[];
  hasMore: boolean;
}

export interface InternalNotificationCount {
  unread: number;
}

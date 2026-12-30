import type { StoreIdentity } from "./catalog";

export interface SupplierDossier {
  contact: { contactName: string; phone: string; legalKind: string };
  location: { departmentCode: string; municipalityCode: string; address: string; dispatchPoint: string };
  business: { businessName: string; reason: string; product: string; monthlyCapacity: string };
}

export interface SupplierApplicationDraft {
  id: string;
  revision: number;
  sections: Partial<SupplierDossier>;
  updatedAt: string;
}

export type SupplierApplicationStatus = "pending" | "approved" | "declined";
export type SupplierInboxView = SupplierApplicationStatus | "all" | "documents";

export interface SupplierApplicationSummary {
  id: string;
  businessName: string;
  status: SupplierApplicationStatus;
  submittedAt: string;
  applicantName: string;
  documentsPending?: number;
}

export interface SupplierApplicationInbox {
  applications: SupplierApplicationSummary[];
  counts: Record<SupplierInboxView, number>;
  hasMore: boolean;
}

export interface SupplierApplicationReview extends SupplierApplicationSummary {
  permissions: import("./internal-permissions").InternalPermission[];
  documentsReady: boolean;
  applicantEmail: string;
  dossier: SupplierDossier | null;
  businessActivity: string;
  decision: string | null;
  reviewedAt: string | null;
  reviewedByName: string | null;
  ownApplication: boolean;
  documents: SupplierDocumentVersion[];
  onboarding: SupplierOnboardedStore | null;
  canOnboard: boolean;
  contracts: SupplierContractVersion[];
}

export interface SupplierOnboardedStore {
  store: {
    id: string; slug: string; name: string; unitNumber: string; isPublished: boolean;
    category: string; description: string | null; profileRevision: number;
  };
  createdAt: string;
  activation: { date: string; reviewer: string | null; reference: string | null; contractVersion: number | null } | null;
}

export type SupplierContractAction = "reviewed" | "returned" | "accepted" | "formalized";

export interface SupplierContractVersion {
  version: number;
  state: "draft" | SupplierContractAction;
  templateVersion: string;
  supplierName: string;
  notificationAddress: string;
  paragraphs: string[];
  digest: string;
  createdAt: string;
  author: string | null;
  events: { action: SupplierContractAction; date: string; actor: string | null; note: string | null }[];
}

export interface SupplierContractFile {
  versions: SupplierContractVersion[];
  acceptance: string;
}

export type SupplierDocumentStatus = "pending" | "accepted" | "correction";

export interface SupplierDocumentVersion {
  id: string;
  kind: string;
  version: number;
  name: string;
  byteSize: number;
  status: SupplierDocumentStatus;
  uploadedAt: string;
  reviewedAt: string | null;
  reason: string | null;
}

export interface StoreProfileSettings extends StoreIdentity {
  isPublished: boolean;
  slug: string;
  unitNumber: string;
  name: string;
  category: string;
  description: string | null;
  storyTitle: string | null;
  storyText: string | null;
  revision: number;
  image: string | null;
  originalImage: string | null;
  customPhoto: boolean;
}

export interface SupplierRegistration {
  storeName: string | null;
  storeSlug: string | null;
  invitation: {
    id: string;
    storeName: string;
    storeSlug: string;
    expiresAt: string;
    permissions: import("./supplier-catalog").TeamPermission[];
  } | null;
  application: {
    id: string;
    businessName: string;
    status: SupplierApplicationStatus;
    submittedAt: string;
    decision: string | null;
    reviewedAt: string | null;
    dossier: SupplierDossier | null;
  } | null;
  draft: SupplierApplicationDraft | null;
}

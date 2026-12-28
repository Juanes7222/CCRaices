export type CatalogRequestKind = "SOL-01" | "SOL-02" | "SOL-03" | "SOL-04" | "SOL-13";
export type CatalogRequestStatus = "draft" | "submitted" | "approved" | "declined" | "published";

export interface CatalogProductBaseline {
  sku: string;
  name: string;
  category: string | null;
  description: string | null;
  imageKey?: string | null;
  priceCop: string;
  versionId: string;
  availableStock: number;
  onHand: number;
}

export interface CatalogRequestSummary {
  id: string;
  photoId?: string;
  kind: CatalogRequestKind;
  status: CatalogRequestStatus;
  subject: string;
  updatedAt: string;
}

export interface CatalogRequest extends CatalogRequestSummary {
  previous: CatalogProductBaseline | null;
  proposal: Record<string, string>;
  revision: number;
  decision: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  publishedAt: string | null;
  editable: boolean;
  ownRequest?: boolean;
}

export interface SupplierCatalogAccess {
  storePublished: boolean;
  orders: boolean;
  requests: boolean;
  createProduct: boolean;
  storeSlug: string;
  storeName: string;
}

export interface SupplierCatalogRequests {
  requests: CatalogRequestSummary[];
  hasMore: boolean;
}

export type CatalogCapability = "review" | "publish" | "edit_copy" | "owner"
  | "create_product" | "edit_details" | "change_price" | "adjust_stock" | "retire_product";

export interface CatalogAdminAccess {
  creator: boolean;
  inbox: boolean;
  editCopy: boolean;
  owner: boolean;
  direct: CatalogRequestKind[];
}

export type CatalogQueueStatus = Exclude<CatalogRequestStatus, "draft">;

export interface CatalogAdminQueue {
  stores: { slug: string; name: string }[];
  counts: Record<CatalogQueueStatus, number>;
  requests: (CatalogRequestSummary & { storeName: string; sku: string | null })[];
  hasMore: boolean;
}

export interface CatalogAdminDetail extends CatalogRequest {
  storeName: string;
  submittedBy: string;
  ownRequest: boolean;
  canReview: boolean;
  canPublish: boolean;
  reviewedByName: string | null;
  publishedByName: string | null;
  baselineChanged: boolean;
}

export type TeamPermission = CatalogCapability | "orders" | "requests";
export interface TeamMember {
  id: string;
  name: string;
  email: string;
  revision: number;
  status: "active" | "pending" | "expired";
  permissions: TeamPermission[];
  expiresAt: string;
  protected: boolean;
}

export interface StoreTeam {
  storeName: string;
  creator: boolean;
  name: string;
  email: string;
  members: TeamMember[];
}

export interface VerifiedMember {
  name: string;
  email: string;
  checkId: string;
}

export interface DirectCatalogProduct {
  sku: string;
  name: string;
  description: string | null;
  versionId: string;
}

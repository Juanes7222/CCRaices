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
    status: "pending" | "approved" | "declined";
    submittedAt: string;
    decision: string | null;
    reviewedAt: string | null;
    dossier: SupplierDossier | null;
  } | null;
  draft: SupplierApplicationDraft | null;
}

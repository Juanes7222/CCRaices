export interface CustomerProfile {
  id: string;
  email: string;
  name: string;
  googleConnected: boolean;
}

export interface CustomerCartLine {
  storeId: string;
  sku: string;
  variant: string;
  count: number;
}

export interface CustomerCart {
  lines: CustomerCartLine[];
  updatedAt: string | null;
}

export interface DeliveryAddress {
  departmentCode: string;
  municipalityCode: string;
  addressLine: string;
  addressDetails: string;
}

export interface SavedCustomerAddress extends DeliveryAddress {
  id: string;
  isDefault: boolean;
}

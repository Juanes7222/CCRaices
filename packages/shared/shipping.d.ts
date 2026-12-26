export type Carrier = "Servientrega" | "Inter Rapidísimo" | "Coordinadora";

export interface ShippingLine {
  sku: string;
  variant: string;
  count: number;
  price: number;
  weight: string;
  packedWeight: string;
}

export interface QuoteRequest {
  storeId: string;
  lines: ShippingLine[];
  department: string;
  municipality: string;
  carrier: Carrier;
  parcels?: number;
  dimensionsCm?: { length: number; width: number; height: number };
  declaredCop?: number;
  freightCop: number;
  reference?: string;
}

export interface ShippingQuote extends QuoteRequest {
  id: string;
  origin: string;
  source: "manual-demo";
  currency: "COP";
  netGrams: number;
  packedGrams: number;
  subtotalCop: number;
  totalCop: number;
}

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
  departmentCode: string;
  municipalityCode: string;
  carrier: Carrier;
  parcels?: number;
  dimensionsCm?: { length: number; width: number; height: number };
  declaredCop?: number;
}

export interface ShippingQuote extends QuoteRequest {
  id: string;
  origin: string;
  source: "raices-settings";
  department: string;
  municipality: string;
  freightCop: number;
  currency: "COP";
  netGrams: number;
  packedGrams: number;
  subtotalCop: number;
  totalCop: number;
}

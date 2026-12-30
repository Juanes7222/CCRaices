export interface DailySales {
  date: string;
  sales: number;
  paid: number;
  units: number;
}

export interface SalesRank {
  name: string;
  shop?: string;
  code: string;
  sales: number;
  units: number;
}

export interface SalesReport {
  days: number;
  custom: boolean;
  today: string;
  store: string | null;
  storeName: string | null;
  stores?: { slug: string; name: string }[];
  daily: DailySales[];
  payments: { paid: number; pending: number; rejected: number; expired: number; cancelled: number };
  fulfillment: { waiting: number; preparing: number; ready: number; shipped: number };
  products: SalesRank[];
  leaders: SalesRank[];
  stock: { available: number; low: number; empty: number };
}

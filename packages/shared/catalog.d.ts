export interface StoreSummary {
  id: string;
  unit: string;
  name: string;
  category: string;
  themeColor: string;
  image: string | null;
  description: string | null;
  story: string | null;
  text: string | null;
}

export interface ProductSummary {
  sku: string;
  storeId: string;
  name: string;
  price: number;
  stock: number;
  weight: string | null;
  packedWeight: string | null;
  variants: string[];
  category: string | null;
  color: string | null;
  leadTime: string | null;
  image: string | null;
  description: string | null;
}

export interface PublicCatalog {
  stores: StoreSummary[];
  products: ProductSummary[];
}

import type { CatalogRequestKind, CatalogRequestStatus } from "@ccraices/shared/supplier-catalog";

export const kinds = {
  "SOL-01": "Nuevo producto",
  "SOL-02": "Modificar ficha",
  "SOL-03": "Cambiar precio",
  "SOL-04": "Ajustar inventario",
  "SOL-13": "Retirar producto",
} satisfies Record<CatalogRequestKind, string>;

export const statusLabel = {
  draft: "Borrador", submitted: "En revisión", approved: "Aprobada", declined: "Rechazada", published: "Publicada",
} satisfies Record<CatalogRequestStatus, string>;

export function isKind(value?: string): value is CatalogRequestKind {
  return typeof value === "string" && Object.hasOwn(kinds, value);
}

const fields = {
  sku: "SKU propuesto", name: "Nombre", category: "Categoría", description: "Descripción",
  priceCop: "Precio en COP", onHand: "Existencia física", weightKg: "Peso del producto (kg)",
  packedWeightKg: "Peso con empaque (kg)", lengthCm: "Largo del paquete (cm)",
  widthCm: "Ancho del paquete (cm)", heightCm: "Alto del paquete (cm)",
  leadTime: "Tiempo de preparación", variants: "Variantes separadas por comas", reason: "Motivo de la solicitud",
};

export const fieldNames = {
  "SOL-01": ["sku", "name", "category", "description", "priceCop", "onHand", "weightKg", "packedWeightKg",
    "lengthCm", "widthCm", "heightCm", "leadTime", "variants", "reason"],
  "SOL-02": ["name", "category", "description", "reason"],
  "SOL-03": ["priceCop", "reason"],
  "SOL-04": ["onHand", "reason"],
  "SOL-13": ["reason"],
} satisfies Record<CatalogRequestKind, (keyof typeof fields)[]>;

export function fieldLabel(key: string) {
  return Object.hasOwn(fields, key) ? fields[key as keyof typeof fields] : key;
}

export const catalogDate = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "America/Bogota" });

import type { CatalogQueueStatus } from "@ccraices/shared/supplier-catalog";

export const queuePath = "/administracion/catalogo";
export const filters = [
  ["submitted", "Por revisar"], ["approved", "Aprobadas"], ["declined", "Rechazadas"], ["published", "Publicadas"],
] as const;
export type Search = { estado?: string; pagina?: string; tienda?: string };

export function readFilters({ estado, pagina, tienda }: Search) {
  const status = filters.find(([key]) => key === estado)?.[0] ?? "submitted";
  const page = typeof pagina === "string" && /^[1-9]\d{0,3}$/.test(pagina) ? Number(pagina) : 1;
  const store = typeof tienda === "string" ? tienda.slice(0, 64) : "";
  return { status, page, store };
}

export function query(status: CatalogQueueStatus, store: string, page = 1) {
  const params = new URLSearchParams({ estado: status });
  if (store) params.set("tienda", store);
  if (page > 1) params.set("pagina", String(page));
  return "?" + params.toString();
}

import type { SupplierInboxView } from "@ccraices/shared/suppliers";

export const applicationsPath = "/postulaciones";
export const statusLabels = { all: "Todas", pending: "Pendientes", approved: "Aprobadas", declined: "Rechazadas" };
export const statusList = ["all", "pending", "approved", "declined"] as const;
export const date = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "America/Bogota" });

export type ApplicationSearch = { estado?: string; pagina?: string; guardada?: string; q?: string; orden?: string; desde?: string };

export function readFilters(search: ApplicationSearch) {
  const status: SupplierInboxView = statusList.find(key => key === search.estado)
    ?? (search.estado === "documents" ? "documents" : "pending");
  const page = typeof search.pagina === "string" && /^[1-9]\d{0,3}$/.test(search.pagina) ? Number(search.pagina) : 1;
  const q = typeof search.q === "string" ? search.q.trim().slice(0, 120) : "";
  const order = search.orden === "asc" || search.orden === "desc" ? search.orden : "default";
  return { status, page, q, order };
}

export function applicationUrl({ status, page = 1, q, order }: {
  status: SupplierInboxView; page?: number; q?: string; order?: string;
}, id?: string) {
  const query = new URLSearchParams();
  if (status !== "pending") query.set("estado", status);
  if (q) query.set("q", q);
  if (order && order !== "default") query.set("orden", order);
  if (page > 1) query.set("pagina", String(page));
  return applicationsPath + (id ? "/" + encodeURIComponent(id) : "") + (query.size ? "?" + query : "");
}

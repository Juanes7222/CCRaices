import type { SupplierApplicationStatus } from "@ccraices/shared/suppliers";

export const applicationsPath = "/administracion/postulaciones";
export const statusLabels = { pending: "Pendientes", approved: "Aprobadas", declined: "Rechazadas" };

export type ApplicationSearch = { estado?: string; pagina?: string; guardada?: string };

export function readFilters(search: ApplicationSearch) {
  const status: SupplierApplicationStatus = search.estado === "approved" || search.estado === "declined" ? search.estado : "pending";
  const page = typeof search.pagina === "string" && /^[1-9]\d{0,3}$/.test(search.pagina) ? Number(search.pagina) : 1;
  return { status, page };
}

export function applicationQuery(status: SupplierApplicationStatus, page: number) {
  const query = new URLSearchParams();
  if (status !== "pending") query.set("estado", status);
  if (page > 1) query.set("pagina", String(page));
  return query;
}

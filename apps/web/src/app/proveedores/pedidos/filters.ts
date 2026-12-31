import type { FulfillmentStatus } from "@ccraices/shared/orders";

export const filters = [
  ["", "Todos"],
  ["awaiting_preparation", "Por preparar"],
  ["preparing", "En preparación"],
  ["ready", "Listos"],
  ["shipped", "Despachados"],
  ["delivered", "Entregados"],
] as const satisfies ReadonlyArray<readonly [FulfillmentStatus | "", string]>;

export function orderQuery({ pagina, estado }: { pagina?: string; estado?: string }) {
  const page = typeof pagina === "string" && /^[1-9]\d{0,3}$/.test(pagina) ? Number(pagina) : 1;
  const status = filters.find(([key]) => key === estado)?.[0] ?? "";
  return { page, status };
}

export function queryString(status: string, page = 1) {
  const params = new URLSearchParams();
  if (status) params.set("estado", status);
  if (page > 1) params.set("pagina", String(page));
  return params.size ? "?" + params : "";
}

export const orderDate = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });

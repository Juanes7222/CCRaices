import type { DeadlineAlert, InboxSource, InternalInboxEntry } from "@ccraices/shared/internal-inbox";
import workflow from "@ccraices/shared/pqrs-workflow.json";

export const centralPath = "/central";
export const deadlineLabels = { overdue: "Vencido", soon: "Por vencer" } satisfies Record<DeadlineAlert, string>;
export const deadlineTime = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota",
});
const localTime = new Intl.DateTimeFormat("sv-SE", {
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Bogota",
});
export const deadlineInput = (value: string) => localTime.format(new Date(value)).replace(" ", "T");

export function casePath(source: string, id: string) {
  return `${centralPath}/${encodeURIComponent(source)}/${encodeURIComponent(id)}`;
}

export function originalDetailUrl(entry: InternalInboxEntry) {
  const id = encodeURIComponent(entry.id);
  if (entry.source === "application") return `/postulaciones/${id}?desde=central`;
  if (entry.source === "internal") return casePath(entry.source, entry.id);
  const path = entry.source === "pqrs" ? `/gestion.html/${id}` : `/administracion/catalogo/${id}`;
  return new URL(path, process.env.ADMIN_STOREFRONT_URL ?? "http://127.0.0.1:3000").href;
}

export const sourceLabels = { pqrs: "PQRS", application: "Postulación", catalog: "Solicitud de catálogo", internal: "Solicitud interna" } satisfies Record<InboxSource, string>;
export const statuses = {
  pqrs: workflow.status,
  application: { pending: "Pendiente", approved: "Aprobación preliminar", declined: "Rechazada" },
  catalog: { submitted: "En revisión", approved: "Aprobada", declined: "Rechazada", published: "Publicada", applied: "Aplicada" },
  internal: { filed: "Radicada", pending_authorization: "Pendiente de autorización", approved: "Aprobada", rejected: "Rechazada",
    scheduled: "Programada", executed: "Ejecutada", verified: "Verificada" },
};

export const returnStages = {
  review: "Por revisar", approved: "Por recibir", received: "Por reembolsar",
  refunded: "Reembolsada", rejected: "Rechazada",
};

type Search = Record<string, string | string[] | undefined>;

function readSource(value: string | undefined): InboxSource | "" {
  return value && (value === "pqrs" || value === "application" || value === "catalog" || value === "internal") ? value : "";
}

export function readFilters(search: Search) {
  const single = (key: string) => typeof search[key] === "string" ? search[key] : undefined;
  const returns = single("tipo") === "devolucion";
  const source = returns ? "pqrs" : readSource(single("origen"));
  const selectedStatus = single("estado") ?? "";
  const [kind, state, extra] = selectedStatus.split(":");
  const statusSource = readSource(kind);
  const validStatus = returns && kind === "return" ? Object.hasOwn(returnStages, state) :
    statusSource && (!source || source === statusSource) && Object.hasOwn(statuses[statusSource], state);
  const status = extra === undefined && state && validStatus ? selectedStatus : "";
  const page = single("pagina") ?? "";
  const selectedAlert = single("alerta") ?? "";
  const alert = selectedAlert === "escalated" || Object.hasOwn(deadlineLabels, selectedAlert) ? selectedAlert : "";
  return { source, status, alert, returns, q: (single("q") ?? "").replace(/\p{Cc}/gu, "").trim().slice(0, 120),
    page: /^[1-9]\d{0,3}$/.test(page) ? Number(page) : 1 };
}

export function centralUrl(filters: ReturnType<typeof readFilters>, page: number) {
  const query = new URLSearchParams();
  if (filters.returns) query.set("tipo", "devolucion");
  if (filters.source) query.set("origen", filters.source);
  if (filters.status) query.set("estado", filters.status);
  if (filters.alert) query.set("alerta", filters.alert);
  if (filters.q) query.set("q", filters.q);
  if (page > 1) query.set("pagina", String(page));
  return centralPath + (query.size ? "?" + query : "");
}

export function statusLabel(entry: InternalInboxEntry) {
  if (entry.returnStage) return returnStages[entry.returnStage];
  switch (entry.source) {
    case "pqrs": return statuses.pqrs[entry.status];
    case "application": return statuses.application[entry.status];
    case "catalog": return statuses.catalog[entry.status];
    case "internal": return statuses.internal[entry.status];
  }
}

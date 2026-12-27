export const requestFilters = [
  ["", "Todas"], ["draft", "Borradores"], ["submitted", "En revisión"], ["approved", "Aprobadas"],
  ["published", "Publicadas"], ["declined", "Rechazadas"],
] as const;

export function requestFilter({ estado, pagina }: { estado?: string; pagina?: string }) {
  const status = requestFilters.find(([key]) => key === estado)?.[0] ?? "";
  const page = typeof pagina === "string" && /^[1-9]\d{0,3}$/.test(pagina) ? Number(pagina) : 1;
  const query = new URLSearchParams();
  if (status) query.set("estado", status);
  if (page > 1) query.set("pagina", String(page));
  return { status, page, query };
}

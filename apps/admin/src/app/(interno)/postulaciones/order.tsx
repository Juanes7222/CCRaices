"use client";

import { ArrowDownUp, ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { applicationUrl, type readFilters } from "./filters";

export function SortOrder({ filters }: { filters: ReturnType<typeof readFilters> }) {
  const router = useRouter();
  const reviewed = filters.status === "declined" || filters.status === "approved";
  const defaultOrder = reviewed ? "default" : filters.status === "pending" ? "asc" : "desc";
  return <label className="order">
    <ArrowDownUp />
    <select aria-label="Ordenar postulaciones" value={filters.order === "default" ? defaultOrder : filters.order} onChange={event =>
      router.push(applicationUrl({ ...filters, page: 1, order: event.target.value }))}>
      {reviewed && <option value="default">Última decisión</option>}
      <option value="desc">Más recientes</option>
      <option value="asc">Más antiguas</option>
    </select>
    <ChevronDown />
  </label>;
}

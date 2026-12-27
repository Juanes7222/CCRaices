"use client";

import { ChevronDown, Store } from "lucide-react";
import { useListFilter } from "../../view-motion";
import type { CatalogAdminQueue, CatalogQueueStatus } from "@ccraices/shared/supplier-catalog";
import { queuePath, query } from "./queue-filters";
import s from "./panel.module.css";

export function StoreFilter({ options, store, status }: {
  options: CatalogAdminQueue["stores"]; store: string; status: CatalogQueueStatus;
}) {
  const { selection, navigate, pending } = useListFilter(store);
  return <label className={s.store} data-filter-loading={pending || undefined}>
    <Store aria-hidden />
    <select value={selection} aria-label="Filtrar por tienda" onChange={event =>
      navigate(queuePath + query(status, event.target.value), event.target.value)}>
      <option value="">Todas las tiendas</option>
      {options.map(item => <option value={item.slug} key={item.slug}>{item.name}</option>)}
    </select>
    <ChevronDown aria-hidden />
  </label>;
}

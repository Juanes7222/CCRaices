"use client";

import { ChevronDown, Store } from "lucide-react";
import { useRouter } from "next/navigation";
import type { CatalogAdminQueue, CatalogQueueStatus } from "@ccraices/shared/supplier-catalog";
import { queuePath, query } from "./queue-filters";
import s from "./panel.module.css";

export function StoreFilter({ options, store, status }: {
  options: CatalogAdminQueue["stores"]; store: string; status: CatalogQueueStatus;
}) {
  const router = useRouter();
  return <label className={s.store}>
    <Store aria-hidden />
    <select value={store} aria-label="Filtrar por tienda" onChange={event =>
      router.push(queuePath + query(status, event.target.value), { scroll: false })}>
      <option value="">Todas las tiendas</option>
      {options.map(item => <option value={item.slug} key={item.slug}>{item.name}</option>)}
    </select>
    <ChevronDown aria-hidden />
  </label>;
}

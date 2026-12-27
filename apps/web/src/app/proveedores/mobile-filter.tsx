"use client";

import { useListFilter } from "../view-motion";
import { ListFilter } from "lucide-react";
import styles from "./supplier.module.css";

export function MobileFilter({ status, options, label, route }: {
  status: string; options: ReadonlyArray<readonly [string, string]>; label: string; route: string;
}) {
  const { selection, navigate, pending } = useListFilter(status);
  return <label className={styles.mobileFilter} data-filter-loading={pending || undefined}>
    <ListFilter aria-hidden />
    <select aria-label={label} value={selection} onChange={event => {
      const next = event.target.value;
      navigate(route + (next ? "?estado=" + encodeURIComponent(next) : ""), next);
    }}>
      {options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
  </label>;
}

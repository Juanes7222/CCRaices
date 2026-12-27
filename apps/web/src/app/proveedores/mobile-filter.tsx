"use client";

import { useRouter } from "next/navigation";
import { ListFilter } from "lucide-react";
import styles from "./supplier.module.css";

export function MobileFilter({ status, options, label, route }: {
  status: string; options: ReadonlyArray<readonly [string, string]>; label: string; route: string;
}) {
  const router = useRouter();
  return <label className={styles.mobileFilter}>
    <ListFilter aria-hidden />
    <select aria-label={label} value={status} onChange={event =>
      router.push(route + (event.target.value ? "?estado=" + encodeURIComponent(event.target.value) : ""), { scroll: false })}>
      {options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
  </label>;
}

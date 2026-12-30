"use client";

import type { InboxSource } from "@ccraices/shared/internal-inbox";
import { AlarmClock, ChevronDown, ChevronsUp, ClockAlert, ListFilter, RotateCcw, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { centralPath, type readFilters, sourceLabels, statuses } from "./filters";
import s from "./inbox.module.css";

type Filters = ReturnType<typeof readFilters>;
const tracking = [
  { value: "", label: "Todos" },
  { value: "overdue", label: "Vencidos", icon: ClockAlert },
  { value: "soon", label: "Por vencer", icon: AlarmClock },
  { value: "escalated", label: "Escalados", icon: ChevronsUp },
] as const;

export function InboxFilters({ filters, sources }: { filters: Filters; sources: InboxSource[] }) {
  const [source, setSource] = useState(filters.source || sources.find(item => filters.status.startsWith(item + ":")) || "");
  const [status, setStatus] = useState(filters.status);
  const filtered = filters.source || filters.status || filters.q || filters.alert;
  const available = sources.filter(item => !source || item === source);

  return <form action={centralPath} role="search" aria-label="Buscar expedientes" className={s.filters}>
    <div className={s.fields}>
      <label><strong>Buscar expediente</strong>
        <span className={s.search}>
          <Search aria-hidden />
          <input type="search" name="q" maxLength={120} defaultValue={filters.q} placeholder="Radicado, asunto o responsable" />
        </span>
      </label>
      <label>Origen
        <span>
          <select name="origen" value={source} onChange={event => {
            const next = event.target.value as Filters["source"];
            setSource(next);
            if (!status.startsWith(next + ":")) setStatus("");
          }}>
            <option value="">Todos</option>
            {sources.map(item => <option key={item} value={item}>{sourceLabels[item]}</option>)}
          </select>
          <ChevronDown aria-hidden />
        </span>
      </label>
      <label>Estado
        <span>
          <select name="estado" value={status} onChange={event => {
            const next = event.target.value;
            setStatus(next);
            // Identical labels can refer to different origins.
            if (!source && next) setSource(next.split(":")[0] as InboxSource);
          }}>
            <option value="">Todos</option>
            {available.map(item => <optgroup key={item} label={sourceLabels[item]}>
              {Object.entries(statuses[item]).map(([state, label]) =>
                <option key={state} value={`${item}:${state}`}>{label}</option>)}
            </optgroup>)}
          </select>
          <ChevronDown aria-hidden />
        </span>
      </label>
      <button className="button" type="submit" name="alerta" value={filters.alert}><ListFilter aria-hidden />Filtrar</button>
    </div>
    <div className={s.toolbar}>
      <div role="group" aria-label="Seguimiento" className={s.views}>
        {tracking.map(item => <button key={item.value} type="submit" name="alerta" value={item.value}
          aria-pressed={filters.alert === item.value}>
          {"icon" in item && <item.icon aria-hidden />}{item.label}
        </button>)}
      </div>
      {filtered && <Link href={centralPath} className={s.reset}><RotateCcw aria-hidden />Limpiar filtros</Link>}
    </div>
  </form>;
}

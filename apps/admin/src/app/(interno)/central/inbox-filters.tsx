"use client";

import type { InboxSource, InternalInbox } from "@ccraices/shared/internal-inbox";
import { AlarmClock, ChevronDown, ChevronsUp, ClockAlert, Inbox, PackageOpen, RotateCcw, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { centralPath, type readFilters, returnStages, sourceLabels, statuses } from "./filters";
import s from "./inbox.module.css";

type Filters = ReturnType<typeof readFilters>;
const tracking = [
  { value: "overdue", label: "Vencidos", icon: ClockAlert },
  { value: "soon", label: "Por vencer", icon: AlarmClock },
  { value: "escalated", label: "Escalados", icon: ChevronsUp },
] as const;

export function InboxFilters({ filters, sources, counts }: Pick<InternalInbox, "sources" | "counts"> & { filters: Filters }) {
  const [source, setSource] = useState(filters.source || sources.find(item => filters.status.startsWith(item + ":")) || "");
  const [status, setStatus] = useState(filters.status);
  const filtered = filters.source || filters.status || filters.q || filters.alert;
  const available = sources.filter(item => !source || item === source);
  const showCounts = !filters.q && !filters.source && !filters.status;

  return <form action={centralPath} role="search" aria-label="Buscar expedientes" className={s.filters}>
    <div className={s.fields} data-returns={filters.returns}>
      <label><strong className="sr-only">Buscar expediente</strong>
        <span className={s.search}>
          <Search aria-hidden />
          <input type="search" name="q" maxLength={120} defaultValue={filters.q} placeholder="Radicado, pedido o producto" />
        </span>
      </label>
      {!filters.returns && <label><strong className="sr-only">Origen</strong>
        <span>
          <select name="origen" value={source} onChange={event => {
            const next = event.target.value as Filters["source"];
            setSource(next);
            if (!status.startsWith(next + ":")) setStatus("");
          }}>
            <option value="">Origen</option>
            {sources.map(item => <option key={item} value={item}>{sourceLabels[item]}</option>)}
          </select>
          <ChevronDown aria-hidden />
        </span>
      </label>}
      <label><strong className="sr-only">Estado</strong>
        <span>
          <select name="estado" value={status} onChange={event => {
            const next = event.target.value;
            setStatus(next);
            // Identical labels can refer to different origins.
            if (!source && next) setSource(next.split(":")[0] as InboxSource);
          }}>
            <option value="">Estado</option>
            {filters.returns && <optgroup label="Devolución">
              {Object.entries(returnStages).map(([key, label]) => <option key={key} value={"return:" + key}>{label}</option>)}
            </optgroup>}
            {available.map(item => <optgroup key={item} label={sourceLabels[item]}>
              {Object.entries(statuses[item]).map(([state, label]) =>
                <option key={state} value={`${item}:${state}`}>{label}</option>)}
            </optgroup>)}
          </select>
          <ChevronDown aria-hidden />
        </span>
      </label>
      {filters.returns && source === "pqrs" && <input type="hidden" name="tipo" value="devolucion" />}
      <button className="button" type="submit" name="alerta" value={filters.alert}>Filtrar</button>
      {filtered && <Link href={centralPath} className={s.reset} title="Limpiar filtros" aria-label="Limpiar filtros"><RotateCcw aria-hidden /></Link>}
    </div>
    <div role="group" aria-label="Seguimiento" className={s.views}>
        {filters.returns ? <Link href={centralPath}><Inbox aria-hidden />Todos <span aria-hidden>{counts.all}</span></Link>
          : <button type="submit" name="alerta" value="" aria-pressed={!filters.alert}>
            <Inbox aria-hidden />Todos {showCounts && <span aria-hidden>{counts.all}</span>}
          </button>}
        {sources.includes("pqrs") && <Link href="/central?tipo=devolucion" aria-current={filters.returns ? "page" : undefined}>
          <PackageOpen aria-hidden />Devoluciones <span aria-hidden>{counts.returns}</span>
        </Link>}
        {tracking.map(item => <button key={item.value} type="submit" name="alerta" value={item.value}
          aria-pressed={filters.alert === item.value}>
          <item.icon aria-hidden />{item.label} {showCounts && <span aria-hidden>{counts[item.value]}</span>}
        </button>)}
    </div>
  </form>;
}

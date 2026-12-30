"use client";

import { useId, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowDownRight, ArrowUpRight, CalendarDays, ChartLine, ChevronDown, Download, FileText,
  Package, ReceiptText, ShoppingBag, Store, Table2, Wallet,
} from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { DailySales, SalesRank, SalesReport } from "@ccraices/shared/reports";
import { dateRange, dayLabel, distributions, exportDaily, format, fullDate, labels, summarize, type Metric, type Segment } from "./metrics";
import styles from "./dashboard.module.css";
import { PeriodPicker, type Period } from "./period-picker";

const metrics = [
  ["sales", Wallet], ["paid", ShoppingBag], ["units", Package], ["average", ReceiptText],
] as const;

function Change({ value, previous, metric }: { value: number; previous: number; metric: Metric }) {
  if (!previous) return <span>{metric === "average" ? "Sin promedio previo" : "Anterior " + format(previous, metric)}</span>;
  if (value === previous) return <span>Sin cambios</span>;
  const rising = value > previous;
  const delta = Math.abs(value / previous - 1);
  const percent = delta < .001 ? "<0,1 %" : delta.toLocaleString("es-CO", { style: "percent", maximumFractionDigits: 1 });
  return <span className={rising ? styles.up : styles.down} title={"Anterior " + format(previous, metric)}>
    {rising ? <ArrowUpRight aria-label="Subió" /> : <ArrowDownRight aria-label="Bajó" />}{percent}
  </span>;
}

function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(...values);
  if (!max || values.length < 2) return null;
  const points = values.map((value, i) => `${i * 72 / (values.length - 1)},${22 - value / max * 20}`).join(" ");
  return <svg className={styles.spark} viewBox="-1 0 74 24" aria-hidden>
    <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
  </svg>;
}

function Trend({ current, previous, metric }: { current: DailySales[]; previous: DailySales[]; metric: Metric }) {
  const [table, setTable] = useState(false);
  const gradient = useId();
  const points = current.map((row, index) => ({
    date: row.date, before: previous[index].date,
    value: summarize([row])[metric], prior: summarize([previous[index]])[metric],
  }));
  const anySales = points.some(row => row.value || row.prior);
  const currency = metric === "sales" || metric === "average";
  return <section className={styles.panel} aria-label="Evolución diaria">
    <div className={styles.panelHead}>
      <h2>{labels[metric]} por día{currency && <small> COP</small>}</h2>
      <button className={styles.toggle} onClick={() => setTable(!table)}>
        {table ? <><ChartLine />Gráfica</> : <><Table2 />Tabla</>}
      </button>
    </div>
    {table ? <div className={styles.scroll} tabIndex={0}>
      <table>
        <thead><tr><th>Fecha</th><th>Actual</th><th>Fecha</th><th>Anterior</th></tr></thead>
        <tbody>{points.map(row => <tr key={row.date}>
          <td>{dayLabel(row.date)}</td><td>{format(row.value, metric)}</td>
          <td>{dayLabel(row.before)}</td><td>{format(row.prior, metric)}</td>
        </tr>)}</tbody>
      </table>
    </div> : current.length === 1 ? <div className={styles.singleDay}>
      {[current, previous].map(rows => {
        const value = summarize(rows)[metric];
        const width = value / (Math.max(points[0].value, points[0].prior) || 1) * 100;
        return <div key={rows[0].date}>
          <div>{fullDate(rows[0].date)}<strong>{format(value, metric)}</strong></div>
          <div className={styles.bar}><i style={{ width: width + "%" }} /></div>
        </div>;
      })}
    </div> : <>
      <div className={styles.key}>
        <span>{dateRange(current)}</span>
        <span>{dateRange(previous)}</span>
      </div>
      <div className={styles.chart} key={metric}>
        {anySales ? <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={points} margin={{ top: 12, right: 20, bottom: 4, left: 0 }} accessibilityLayer>
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ac5429" stopOpacity={.28} />
                <stop offset="100%" stopColor="#ac5429" stopOpacity={.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="#e8e3dc" strokeDasharray="4 4" />
            <XAxis dataKey="date" tickFormatter={dayLabel} axisLine={false} tickLine={false} tickMargin={12}
              minTickGap={20} tick={{ fontSize: 12, fill: "#75685e" }} />
            <YAxis tickFormatter={value => format(value, metric, true)} axisLine={false} tickLine={false}
              width={currency ? 70 : 34} tick={{ fontSize: 12, fill: "#75685e" }} allowDecimals={currency} />
            <Tooltip isAnimationActive={false} cursor={{ stroke: "#996144", strokeDasharray: "4 3" }}
              content={({ active, label }) => {
                const row = active && points.find(point => point.date === label);
                return row ? <div className={styles.tooltip}>
                  <div>{dayLabel(row.date)} <strong>{format(row.value, metric)}</strong></div>
                  <div>{dayLabel(row.before)} <strong>{format(row.prior, metric)}</strong></div>
                </div> : null;
              }} />
            <Area dataKey="prior" name="Anterior" type="linear" stroke="#738174" strokeDasharray="5 5"
              strokeWidth={2} fill="none" isAnimationActive={false} />
            <Area dataKey="value" name={labels[metric]} type="linear" stroke="#a04c27" strokeWidth={2.6}
              fill={`url(#${gradient})`} isAnimationActive={false} dot={points.length <= 7 ? { r: 3, fill: "#fff" } : false} />
          </AreaChart>
        </ResponsiveContainer> : <div className={styles.blank}>
          <ChartLine /><strong>Aún no hay ventas en estos períodos</strong>
          Prueba con otro período.
        </div>}
      </div>
    </>}
  </section>;
}

function OrderRing({ items }: { items: Segment[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const active = hover ?? pinned;
  const item = active === null ? null : items[active];
  const total = items.reduce((sum, [, count]) => sum + count, 0);
  const percent = (n: number) => total ? Math.round(n / total * 100) + "%" : "—";
  const toggle = (index: number) => setPinned(current => current === index ? null : index);
  let offset = 0;
  return <div onKeyDown={e => { if (e.key === "Escape") { setHover(null); setPinned(null); } }}>
    <div className={styles.ring} aria-hidden>
      <svg viewBox="0 0 160 160" fill="none" onPointerLeave={() => setHover(null)}>
        {!total && <circle cx="80" cy="80" r="65" stroke="#eeeae4" strokeWidth="19" />}
        {items.map(([label, n, color], i) => {
          if (!n) return null;
          const length = n / total * 100;
          const start = offset;
          offset += length;
          return <circle key={label} data-state={label} cx="80" cy="80" r="65" pathLength="100"
            transform="rotate(-90 80 80)" stroke={color} strokeWidth={active === i ? 25 : 19}
            strokeDasharray={length + " 100"} strokeDashoffset={-start} opacity={active === null || active === i ? 1 : .38}
            onPointerEnter={event => { if (event.pointerType === "mouse") setHover(i); }}
            onPointerLeave={() => setHover(null)} onClick={() => toggle(i)} />;
        })}
      </svg>
      <div key={active ?? "all"}>
        <strong>{item ? item[1] : total}</strong>
        {item ? <><span>{item[0]}</span><b>{percent(item[1])}</b></> : total === 1 ? "pedido" : "pedidos"}
      </div>
    </div>
    <ul className={styles.legend}>
      {items.map(([label, count, color], i) => <li key={label}>
        <button aria-pressed={pinned === i} data-highlight={active === i} onClick={() => toggle(i)}
          onPointerEnter={e => { if (e.pointerType === "mouse") setHover(i); }} onPointerLeave={() => setHover(null)}
          onFocus={e => { if (e.target.matches(":focus-visible")) setHover(i); }} onBlur={() => setHover(null)}>
          <i style={{ background: color }} />{label}<strong>{count}</strong><span>{percent(count)}</span>
        </button>
      </li>)}
    </ul>
  </div>;
}

function Distribution({ items }: { items: Segment[] }) {
  return <>
    <div className={styles.track} aria-hidden>
      {items.map(([label, count, color]) => count > 0 && <span key={label} style={{ flex: count, background: color }} />)}
    </div>
    <ul className={styles.legend}>
      {items.map(([label, count, color]) => <li key={label}>
        <i style={{ background: color }} />{label}<strong>{count}</strong>
      </li>)}
    </ul>
  </>;
}

function Ranking({ rows, storePeriod, showShop }: { rows: SalesRank[]; storePeriod?: Period; showShop?: boolean }) {
  const metric = storePeriod ? "sales" : "units";
  return <section className={styles.panel}>
    <h2>{storePeriod ? "Tiendas con más ventas" : "Productos más vendidos"}</h2>
    <p>{storePeriod ? "Por valor de ventas en COP" : "Por unidades vendidas"}</p>
    {rows.length ? <ol className={styles.ranking}>
      {rows.map(row => <li key={row.code}>
        <div>
          <span>{storePeriod ? <>
            <Link prefetch={false} href={{ query: { ...storePeriod, tienda: row.code } }}>{row.name}</Link>
            <small>{row.units} {row.units === 1 ? "unidad" : "unidades"}</small>
          </> : <>{row.name}{showShop && <small>{row.shop}</small>}</>}</span>
          <strong>{format(row[metric], metric)}</strong>
        </div>
        <div className={styles.bar}><i style={{ width: row[metric] / (rows[0][metric] || 1) * 100 + "%" }} /></div>
      </li>)}
    </ol> : <p className={styles.empty}>No hay pedidos pagados en este período.</p>}
  </section>;
}

function Toolbar({ report, metric, period, pending, filter }: {
  report: SalesReport; metric: Metric; period: Period; pending: boolean;
  filter: (period: Period, slug: string | null) => void;
}) {
  const { daily, days, stores, store, today } = report;
  const compactDate = (date: string) => date.slice(8) + "/" + date.slice(5, 7);
  const [picker, setPicker] = useState<"keyboard" | "pointer" | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = pending || saving;
  async function pdf() {
    setFailed(false);
    setSaving(true);
    try {
      const { exportPdf } = await import("./pdf");
      await exportPdf(report, metric);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return <>
    <div className={styles.heading}>
      <h1>Reportes</h1>
      <div className={styles.controls}>
        {stores && <label><Store /><select aria-label="Tienda" value={store ?? ""} disabled={busy}
          onChange={event => filter(period, event.target.value)}>
          <option value="">Todas las tiendas</option>
          {stores.map(shop => <option key={shop.slug} value={shop.slug}>{shop.name}</option>)}
        </select><ChevronDown /></label>}
        <button className={styles.period} aria-haspopup="dialog" aria-expanded={!!picker}
          aria-label={"Período, " + dateRange(daily.slice(days))} disabled={busy}
          onClick={event => setPicker(event.detail ? "pointer" : "keyboard")}>
          <CalendarDays />
          {"desde" in period ? <>
            <span>{dateRange(daily.slice(days))}</span>
            <span className={styles.compactPeriod}>
              {compactDate(period.desde)}{days > 1 && " – " + compactDate(period.hasta)}
            </span>
          </> : <span>Últimos {days} días</span>}
          <ChevronDown />
        </button>
        <div className={styles.exports}>
          <button className={styles.secondary} onClick={() => exportDaily(report)} disabled={busy} aria-label="Exportar CSV" title="Descargar ventas diarias de ambos períodos"><Download />CSV</button>
          <button onClick={pdf} disabled={busy} title="Descargar el reporte con la gráfica seleccionada"><FileText />{saving ? "Generando…" : "Descargar PDF"}</button>
        </div>
      </div>
    </div>
    {failed && <p role="alert">No se pudo generar el PDF. Intenta descargarlo de nuevo.</p>}
    {picker && <PeriodPicker initial={period} today={today} keyboard={picker === "keyboard"}
      onClose={() => setPicker(null)} onApply={value => { setPicker(null); filter(value, store); }} />}
  </>;
}

export function Dashboard({ report }: { report: SalesReport }) {
  const [metric, setMetric] = useState<Metric>("sales");
  const [pending, start] = useTransition();
  const router = useRouter();
  const pathname = usePathname();
  const { daily, days, stores, store } = report;
  const { orders, shipping, inventory } = distributions(report);
  const previous = daily.slice(0, days);
  const current = daily.slice(days);
  const totals = summarize(current);
  const before = summarize(previous);
  const period: Period = report.custom ? { desde: current[0].date, hasta: current.at(-1)!.date } : { dias: String(days) };
  const scope = JSON.stringify([period, store]);

  function filter(range: Period, slug: string | null) {
    const params = new URLSearchParams(range);
    if (stores && slug) params.set("tienda", slug);
    start(() => router.push(pathname + "?" + params, { scroll: false }));
  }

  return <div className={styles.report} aria-busy={pending}>
    <Toolbar key={scope} report={report} metric={metric} pending={pending} period={period} filter={filter} />
    <p className={styles.caption} role="status">{pending ? "Actualizando reportes…" :
      `${dateRange(current)} · Comparado con ${days === 1 ? "el día anterior" : "los " + days + " días anteriores"} · COP sin envío`}</p>
    <div className={styles.metrics} role="group" aria-label="Indicador de la gráfica diaria">
      {metrics.map(([key, Icon]) => <button key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>
        <span><Icon />{labels[key]}</span>
        <strong>{format(totals[key], key)}</strong>
        <Change value={totals[key]} previous={before[key]} metric={key} />
        <Sparkline key={scope} values={current.map(day => key === "average" ? summarize([day]).average : day[key])} />
      </button>)}
    </div>
    <div className={styles.charts} key={"charts" + scope}>
      <Trend current={current} previous={previous} metric={metric} />
      <section className={styles.panel}>
        <h2>Estado de los pedidos</h2>
        <OrderRing items={orders} />
      </section>
    </div>
    <div className={styles.details} key={"details" + scope}>
      {stores && !store && <Ranking rows={report.leaders} storePeriod={period} />}
      <Ranking rows={report.products} showShop={!store} />
      <section className={styles.panel}>
        <h2>Despacho de pedidos</h2>
        <p>Pedidos pagados del período</p>
        <Distribution items={shipping} />
      </section>
      <section className={styles.panel}>
        <h2>Inventario actual</h2>
        <p>Productos publicados al {fullDate(report.today)}</p>
        <Distribution items={inventory} />
      </section>
    </div>
    <p className={styles.note}>Los pedidos se agrupan por fecha de creación en Colombia. Las ventas incluyen solo pagos simulados aprobados. {current.at(-1)!.date === report.today && "El día de hoy sigue en curso."}</p>
  </div>;
}

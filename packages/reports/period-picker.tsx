import { useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, Check, X } from "lucide-react";
import { DayPicker } from "react-day-picker";
import { es } from "react-day-picker/locale";
import { fullDate } from "./metrics";
import styles from "./period-picker.module.css";

export type Period = { dias: string } | { desde: string; hasta: string };

const day = 86_400_000;
const iso = (date: Date) => date.toISOString().slice(0, 10);
const monthName = new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "UTC" });

export function PeriodPicker({ initial, today, onClose, onApply, keyboard }: {
  initial: Period; today: string; onClose: () => void; onApply: (period: Period) => void; keyboard: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const last = new Date(today);
  const since = (days: number) => new Date(last.getTime() - (days - 1) * day);
  const [preset, setPreset] = useState("dias" in initial ? initial.dias : "");
  const [start, setStart] = useState(() => "desde" in initial ? new Date(initial.desde) : since(Number(initial.dias)));
  const [end, setEnd] = useState<Date | null>(() => "hasta" in initial ? new Date(initial.hasta) : last);
  const [month, setMonth] = useState(end ?? start);
  const pointer = useRef(!keyboard);
  const [preview, setPreview] = useState<Date | null>(null);
  const candidate = end ?? preview ?? start;
  const [from, to] = candidate < start ? [candidate, start] : [start, candidate];
  const count = (to.getTime() - from.getTime()) / day + 1;

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    element.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus({ preventScroll: true });
    return () => element.close();
  }, []);

  function navigate(date: Date) {
    const grid = dialog.current?.querySelector("tbody");
    if (grid && pointer.current && iso(date).slice(0, 7) !== iso(month).slice(0, 7)
      && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      grid.getAnimations().forEach(animation => animation.cancel());
      grid.animate([
        { opacity: .25, transform: date < month ? "translateX(-7%)" : "translateX(7%)" },
        { opacity: 1, transform: "translateX(0)" },
      ], { duration: 200, easing: getComputedStyle(grid).getPropertyValue("--ease").trim() });
    }
    setMonth(date);
    setPreview(null);
  }

  function choose(date: Date) {
    setPreset("");
    setPreview(null);
    if (end) {
      setStart(date);
      setEnd(null);
    } else {
      setStart(date < start ? date : start);
      setEnd(date < start ? start : date);
    }
  }

  return <dialog ref={dialog} className={styles.picker} aria-labelledby={title}
    data-keyboard={keyboard} onKeyDownCapture={() => { pointer.current = false; }}
    onPointerDown={() => { pointer.current = true; }}
    onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    onCancel={e => { e.preventDefault(); onClose(); }}>
    <div className={styles.content}>
      <div className={styles.heading}>
        <h2 id={title}>Elegir período</h2>
        <button aria-label="Cerrar calendario" onClick={onClose}><X /></button>
      </div>
      <div className={styles.dates} aria-live="polite">
        <div><small>Desde</small>{fullDate(iso(from))}</div>
        <ArrowRight />
        <div><small>Hasta</small>{end || preview ? fullDate(iso(to)) : "Elige el final"}</div>
        <span>{!end && !preview ? "Inicio" : count === 1 ? "1 día" : count + " días"}</span>
      </div>
      <div className={styles.presets} role="group" aria-label="Períodos rápidos">
        {[7, 30, 90].map(n => <button key={n} aria-pressed={preset === String(n)} aria-label={"Últimos " + n + " días"}
          onClick={() => {
            setPreset(String(n)); setStart(since(n)); setEnd(last); navigate(last);
          }}>{n} días</button>)}
      </div>
      <div className={styles.calendar} data-preview={!!preview && !end}
        onPointerLeave={() => setPreview(null)}>
        <DayPicker mode="range" locale={es} timeZone="UTC" today={last} weekStartsOn={1}
          fixedWeeks showOutsideDays captionLayout="dropdown" navLayout="around" reverseYears
          month={month} endMonth={last} onMonthChange={navigate}
          selected={{ from, to }} onSelect={(_, date) => choose(date)}
          disabled={end ? { after: last } : [
            { after: last }, { before: new Date(start.getTime() - 365 * day) },
            { after: new Date(start.getTime() + 365 * day) },
          ]}
          onDayMouseEnter={(date, flags) => {
            if (!end && !flags.disabled && window.matchMedia("(hover: hover) and (pointer: fine)").matches) setPreview(date);
          }}
          onDayMouseLeave={() => setPreview(null)}
          onDayFocus={(date, flags, event) => {
            if (!end && !flags.disabled && event.target.matches(":focus-visible")) setPreview(date);
          }}
          onDayBlur={() => setPreview(null)}
          formatters={{ formatMonthDropdown: date => monthName.format(date) }}
          labels={{ labelNext: () => "Mes siguiente", labelPrevious: () => "Mes anterior",
            labelMonthDropdown: () => "Mes", labelYearDropdown: () => "Año",
            labelDayButton: date => fullDate(iso(date)) }}
        />
      </div>
      <p className={styles.hint}>{end ? "Para un solo día, elige la misma fecha dos veces." : "Elige la otra fecha. Puedes incluir hasta 366 días."}</p>
      <div className={styles.actions}>
        <button onClick={onClose}>Cancelar</button>
        <button disabled={!end} onClick={() => onApply(preset ? { dias: preset } : { desde: iso(from), hasta: iso(to) })}>
          <Check />Aplicar fechas
        </button>
      </div>
    </div>
  </dialog>;
}

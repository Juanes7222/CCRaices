"use client";

import { CircleHelp } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import s from "./editor.module.css";

let lastClosed = 0;

export function FieldHelp({ label, children }: { label: string; children: string }) {
  const id = useId();
  const anchor = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const pinned = useRef(false);

  function close() {
    window.clearTimeout(timer.current);
    pinned.current = false;
    setOpen(false);
  }

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useLayoutEffect(() => {
    if (!open) return;
    const root = anchor.current!;
    const bubble = tip.current!;
    function place() {
      const box = root.getBoundingClientRect();
      const above = box.top > bubble.offsetHeight + 12;
      const left = Math.max(12, Math.min(box.left + box.width / 2 - bubble.offsetWidth / 2,
        document.documentElement.clientWidth - bubble.offsetWidth - 12));
      bubble.style.left = left + "px";
      bubble.style.top = (above ? box.top - bubble.offsetHeight : box.bottom) + "px";
      bubble.style.transformOrigin = (box.left + box.width / 2 - left) + (above ? "px bottom" : "px top");
    }
    function outside(event: Event) {
      if (!root.contains(event.target as Node)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      lastClosed = Date.now();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return <span className={s.help} ref={anchor}
    onPointerEnter={event => {
      if (event.pointerType !== "mouse") return;
      window.clearTimeout(timer.current);
      if (Date.now() - lastClosed < 350) setOpen(true);
      else timer.current = window.setTimeout(() => setOpen(true), 260);
    }}
    onPointerLeave={() => { if (!pinned.current && !anchor.current?.matches(":has(:focus-visible)")) close(); }}>
    <button type="button" aria-label={"Ayuda sobre " + label} aria-describedby={id} aria-expanded={open}
      onFocus={event => { if (event.currentTarget.matches(":focus-visible")) setOpen(true); }}
      onBlur={close} onClick={() => {
        if (pinned.current) return close();
        pinned.current = true;
        setOpen(true);
      }}><CircleHelp aria-hidden /></button>
    <span id={id} role="tooltip" ref={tip} hidden={!open} className={s.tip}><span>{children}</span></span>
  </span>;
}

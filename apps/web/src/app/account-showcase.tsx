"use client";

import Image from "next/image";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { StoreLink } from "./store-link";
import type { Shop } from "../data/market";

type WindowShop = Pick<Shop, "id" | "name" | "unit"> & { image: string };

export function AccountShowcase({ shops, children }: { shops: WindowShop[]; children: ReactNode }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [hover, setHover] = useState(false);
  const [hidden, setHidden] = useState(false);
  const current = shops[index] ?? shops[0];
  const rotating = playing && !hover && !hidden && shops.length > 1;

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => setPlaying(false);
    const visibility = () => setHidden(document.hidden);
    visibility();
    if (!motion.matches && !document.querySelector(".account-page:focus-within")) setPlaying(true);
    motion.addEventListener("change", stop);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      motion.removeEventListener("change", stop);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);

  useEffect(() => {
    if (!rotating) return;
    const timer = window.setInterval(() => setIndex(i => (i + 1) % shops.length), 6000);
    return () => window.clearInterval(timer);
  }, [rotating, shops.length]);

  function step(direction: number) {
    setPlaying(false);
    setIndex(i => (i + direction + shops.length) % shops.length);
  }

  return <section className="account-page">
    <div className="account-shell" onFocusCapture={() => setPlaying(false)} onPointerDown={() => setPlaying(false)}>
      {children}
    </div>
    <div className="account-window" role="group" aria-label="Tiendas de Raíces" aria-roledescription="carrusel"
      onPointerEnter={event => { if (event.pointerType === "mouse") setHover(true); }}
      onPointerLeave={() => setHover(false)}
      onFocusCapture={event => { if (event.target.matches(":focus-visible")) setPlaying(false); }}>
      {shops.map((shop, i) => <Image key={shop.id} src={shop.image} alt="" fill unoptimized
        preload={i === 0} fetchPriority={i === 0 ? "high" : "low"} className={current.id === shop.id ? "active-shop" : undefined} />)}
      {!current && <Image src="/imagenes/entrada.webp" className="active-shop" alt="" fill unoptimized />}
      {shops.length > 1 && <div className="window-controls">
        <button type="button" aria-label={playing ? "Pausar recorrido" : "Reproducir recorrido"}
          onClick={() => setPlaying(!playing)}>{playing ? <Pause /> : <Play />}</button>
        <button type="button" aria-label="Tienda anterior" onClick={() => step(-1)}><ChevronLeft /></button>
        <button type="button" aria-label="Tienda siguiente" onClick={() => step(1)}><ChevronRight /></button>
      </div>}
      {current && <div aria-live={rotating ? "off" : "polite"} aria-atomic="true">
        <StoreLink className="window-caption" href={"/tiendas/" + current.id} prefetch={false}>
          <small>Local {current.unit}</small>
          <span key={current.id}>{current.name} <ArrowUpRight /></span>
        </StoreLink>
      </div>}
    </div>
  </section>;
}

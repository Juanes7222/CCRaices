"use client";

import Image from "next/image";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useState, type ReactNode } from "react";
import styles from "../supplier.module.css";

export type Workshop = { id: string; name: string; unit: string; image: string };

export function AccessStep({ step, children }: { step?: 1 | 2 | 3; children: ReactNode }) {
  return <div className={styles.accessBody}>
    {step && <ol className={styles.steps} aria-label="Registro de proveedor">
      {["Cuenta", "Negocio", "Revisión"].map((label, i) =>
        <li key={label} aria-current={step === i + 1 ? "step" : undefined} data-done={step > i + 1}>
          <span>{step > i + 1 ? <><Check aria-hidden /><span className="sr-only">Completado</span></> : i + 1}</span>
          {label}
        </li>)}
    </ol>}
    {children}
  </div>;
}

export function WorkshopPhoto({ shops, selected }: { shops: Workshop[]; selected?: string }) {
  const [index, setIndex] = useState(0);
  const shop = selected ? shops.find(item => item.id === selected) : shops[index];
  const browse = !selected && shops.length > 1;
  return <figure className={styles.photo}>
    <Image key={shop?.id} src={shop?.image ?? "/imagenes/entrada.webp"} alt="" fill unoptimized
      data-shop={shop?.id} loading="eager" />
    <figcaption>
      <div key={shop?.id} aria-live="polite" aria-atomic="true">
        <span>{shop ? "Local " + shop.unit : "Cartago, Valle del Cauca"}</span>
        <strong>{shop?.name ?? "Centro Comercial Raíces"}</strong>
      </div>
      {browse && <div className={styles.controls}>
        <button type="button" aria-label="Ver local anterior" onClick={() => setIndex((index + shops.length - 1) % shops.length)}>
          <ArrowLeft aria-hidden />
        </button>
        <button type="button" aria-label="Ver siguiente local" onClick={() => setIndex((index + 1) % shops.length)}>
          <ArrowRight aria-hidden />
        </button>
      </div>}
    </figcaption>
  </figure>;
}

"use client";

import { RotateCcw, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { frameStyle, type FramedPhoto } from "./photo-frame";
import s from "./photo-crop.module.css";

const center = { x: 50, y: 50, zoom: 100 };
const clamp = (value: number) => Math.min(100, Math.max(0, value));

export function PhotoCrop({ source, initial, onApply, onClose }: {
  source: string;
  initial?: FramedPhoto;
  onApply: (crop: FramedPhoto) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const drag = useRef<{ x: number; y: number; startX: number; startY: number; scale: number }>(null);
  const title = useId();
  const instructions = useId();
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>();
  const [failed, setFailed] = useState(false);
  const [position, setPosition] = useState(() => {
    if (!initial) return center;
    const { width, height, frame } = initial;
    return {
      zoom: Math.min(300, Math.min(width, height) / frame.size * 100),
      x: width === frame.size ? 50 : frame.left / (width - frame.size) * 100,
      y: height === frame.size ? 50 : frame.top / (height - frame.size) * 100,
    };
  });

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  const width = dimensions?.width ?? 0;
  const height = dimensions?.height ?? 0;
  const size = Math.max(1, Math.round(Math.min(width, height) * 100 / position.zoom));
  const crop = {
    width,
    height,
    frame: {
      size,
      left: Math.round((width - size) * position.x / 100),
      top: Math.round((height - size) * position.y / 100),
    },
  };

  return <dialog ref={dialog} className={s.dialog} aria-labelledby={title} aria-describedby={instructions}
    onClose={onClose} onKeyDown={event => {
      if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault();
    }}>
    <header>
      <div>
        <h2 id={title}>Ajustar encuadre</h2>
        <p id={instructions}>Arrastra la foto o ajusta los controles para encuadrarla.</p>
      </div>
      <button type="button" className={s.close} aria-label="Cerrar encuadre" onClick={() => dialog.current?.close()}><X aria-hidden /></button>
    </header>
    <div className={s.body}>
      <figure>
        <div className={s.image} data-ready={!!dimensions}
          onPointerDown={event => {
            if (!dimensions || event.button !== 0 || !event.isPrimary) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { x: event.clientX, y: event.clientY, startX: position.x, startY: position.y,
              scale: size / event.currentTarget.clientWidth };
          }}
          onPointerMove={event => {
            const start = drag.current;
            if (!start || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
            const pan = (startPosition: number, movement: number, range: number) =>
              range > 0 ? clamp(startPosition - movement * start.scale / range * 100) : startPosition;
            setPosition(current => ({
              ...current,
              x: pan(start.startX, event.clientX - start.x, width - size),
              y: pan(start.startY, event.clientY - start.y, height - size),
            }));
          }}
          onLostPointerCapture={() => { drag.current = null; }}>
          <img src={source} alt="Vista previa de la foto en el catálogo" draggable={false} style={dimensions ? frameStyle(crop) : undefined}
            onLoad={event => {
              const { naturalWidth, naturalHeight } = event.currentTarget;
              if (naturalWidth && naturalHeight) setDimensions({ width: naturalWidth, height: naturalHeight });
              else setFailed(true);
            }} onError={() => setFailed(true)} />
          {!dimensions && <p role={failed ? "alert" : "status"}>{failed ? "No pudimos abrir la foto." : "Cargando vista previa…"}</p>}
        </div>
        <figcaption>Vista del catálogo</figcaption>
      </figure>
      <div className={s.controls}>
        <label>Zoom <span aria-hidden>{Math.round(position.zoom)}%</span>
          <input type="range" min="100" max="300" value={position.zoom} aria-valuetext={Math.round(position.zoom) + "%"} disabled={!dimensions}
            onChange={event => setPosition({ ...position, zoom: Number(event.target.value) })} />
        </label>
        <label>Posición horizontal
          <input type="range" min="0" max="100" value={position.x} disabled={width <= size}
            onChange={event => setPosition({ ...position, x: Number(event.target.value) })} />
        </label>
        <label>Posición vertical
          <input type="range" min="0" max="100" value={position.y} disabled={height <= size}
            onChange={event => setPosition({ ...position, y: Number(event.target.value) })} />
        </label>
        <button type="button" className={s.reset} disabled={!dimensions} onClick={() => setPosition(center)}>
          <RotateCcw aria-hidden /> Restablecer
        </button>
      </div>
    </div>
    <div className={s.actions}>
      <button type="button" className="text-link" onClick={() => dialog.current?.close()}>Cancelar</button>
      <button type="button" className="btn primary" disabled={!dimensions} onClick={() => {
        onApply(crop);
        dialog.current?.close();
      }}>Aplicar recorte</button>
    </div>
  </dialog>;
}

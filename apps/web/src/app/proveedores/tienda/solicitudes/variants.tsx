import { Plus, X } from "lucide-react";
import { useRef, useState } from "react";
import { FieldHelp } from "./field-help";
import s from "./editor.module.css";

export function Variants({ initial, change, error }: {
  initial: string; change: (value: string) => void; error?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [custom, setCustom] = useState(initial !== "Estándar");
  const [items, setItems] = useState(() => custom ? initial.split(",").map(item => item.trim()).filter(Boolean) : []);
  const [draft, setDraft] = useState("");

  function update(next: string[], text: string) {
    setItems(next);
    setDraft(text);
    change([...next, ...(text.trim() ? [text.trim()] : [])].join(","));
  }

  function add() {
    if (!draft.trim()) return;
    const next = [...items, ...draft.split(",").map(item => item.trim()).filter(Boolean)];
    update(next, "");
    input.current?.focus();
  }

  return <div>
    <div className={s.line}>
      <span id="variants-title">Presentación</span>
      <FieldHelp label="las variantes">Si vendes varios colores o tamaños, agrega cada opción. Todas comparten precio e inventario.</FieldHelp>
    </div>
    <div className={s.choice} role="group" aria-labelledby="variants-title">
      <button type="button" aria-pressed={!custom} onClick={() => {
        setCustom(false);
        change("Estándar");
      }}>Única</button>
      <button type="button" aria-pressed={custom} onClick={() => {
        setCustom(true);
        update(items, draft);
      }}>Con variantes</button>
    </div>
    {custom && <div className={s.variants}>
      {items.map((item, index) => <button key={index} type="button" aria-label={"Eliminar " + item}
        onClick={() => {
          update(items.filter((_, i) => i !== index), draft);
          input.current?.focus();
        }}>{item}<X aria-hidden /></button>)}
      <div className={s.withAction}>
        <input id="variants" ref={input} aria-label="Nueva variante" placeholder="Ej. Cuero natural" autoComplete="off" maxLength={80}
          value={draft} aria-invalid={!!error} aria-describedby={error ? "variants-error" : undefined}
          onChange={event => update(items, event.target.value)}
          onKeyDown={event => {
            if ((event.key === "Enter" || event.key === ",") && !event.nativeEvent.isComposing) {
              event.preventDefault();
              add();
            }
          }} />
        <button type="button" disabled={!draft.trim()} onClick={add}><Plus aria-hidden /> Añadir</button>
      </div>
      {error && <p id="variants-error" role="alert" className={s.error}>{error}</p>}
    </div>}
  </div>;
}

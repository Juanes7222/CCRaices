"use client";

import { ArrowLeft, ArrowRight, Check, Save } from "lucide-react";
import { useActionState, useEffect, useRef, useState, type ComponentProps } from "react";
import { CategoryPicker } from "../category-picker";
import { PhotoInput, usePhoto } from "../../../media/photo-input";
import { MoneyInput } from "../../../money-input";
import { fieldNames } from "../request-fields";
import { saveCatalogRequest } from "./actions";
import type { ProposalForm } from "./forms";
import { FieldHelp } from "./field-help";
import { productError, suggestSku, type ProductValues } from "./product-fields";
import { ProductSummary } from "./product-summary";
import { ProposalProgress } from "./progress";
import { nextIncomplete, proposalSteps } from "./steps";
import { Variants } from "./variants";
import styles from "../../supplier.module.css";
import s from "./editor.module.css";

const headings = ["Datos del producto", "Precio e inventario", "Peso y medidas"];
const prepTimes = ["Mismo día", "1 día hábil", "2 días hábiles", "3 días hábiles"];

type Options = {
  help?: string; unit?: string; max?: number; multiline?: boolean;
};

export function ProductEditor({ context, categories, step, initial, saved, photoId }: ComponentProps<typeof ProposalForm>) {
  const photo = usePhoto(photoId ? "/media/borradores/" + photoId : null);
  const [state, action, pending] = useActionState(saveCatalogRequest.bind(null, context), {});
  const [values, setValues] = useState<ProductValues>(() => initial ?? { variants: "Estándar" });
  const [touched, setTouched] = useState<string[]>([]);
  const [focus, setFocus] = useState("");
  const [changed, setChanged] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!saved || !heading.current) return;
    heading.current.focus({ preventScroll: true });
    heading.current.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [saved, step]);
  const direct = !!context.directStore;
  const steps = proposalSteps("SOL-01", direct);
  const missing = nextIncomplete(steps, initial ?? {});
  const current = step !== undefined && steps[step] ? step : Math.max(0, missing);
  const active = steps[current];
  const review = steps.every((step, index) => index === current || step.fields.every(key => !productError(key, values)));
  const hidden = fieldNames["SOL-01"].filter(key => key === "variants" || !active.fields.includes(key));

  function change(key: string, value: string) {
    setChanged(true);
    setValues(previous => ({ ...previous, [key]: value }));
  }

  function errorFor(key: string) {
    return touched.includes(key) ? productError(key, values) : undefined;
  }

  function field(key: string, label: string, placeholder: string, { help, unit, max, multiline }: Options = {}) {
    const value = values[key] ?? "";
    const error = errorFor(key);
    const decimal = unit === "kg" || unit === "cm";
    const inputProps = {
      id: key, name: key, value, placeholder, required: true,
      "aria-invalid": !!error, "aria-describedby": error ? key + "-error" : undefined,
      "aria-label": unit ? label + " en " + unit : undefined,
      onFocus: () => setFocus(key),
      onBlur: () => {
        setFocus("");
        if (value && !touched.includes(key)) setTouched(previous => [...previous, key]);
      },
    };
    const props = {
      ...inputProps, maxLength: max,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const text = event.target.value;
        change(key, decimal ? text.replace(",", ".") : text);
      },
    };
    return <div className={s.field}>
      <div className={s.line}>
        <label htmlFor={key}>{label}</label>
        {help && <FieldHelp label={label.toLocaleLowerCase("es")}>{help}</FieldHelp>}
        {multiline && <small>{value.length} / {max}</small>}
      </div>
      {multiline ? <textarea {...props} rows={3} /> :
        <div className={key === "sku" ? s.withAction : s.input}>
          {key === "priceCop"
            ? <MoneyInput {...inputProps} onValueChange={value => change(key, value)} maxDigits={10} />
            : <input {...props} inputMode={decimal ? "decimal" : unit ? "numeric" : undefined}
                autoComplete="off" spellCheck={key === "sku" ? false : undefined} />}
          {unit && <span aria-hidden>{unit}</span>}
          {key === "sku" && <button type="button" onClick={() => change("sku", suggestSku(values.name ?? "", context.id))}>
            Sugerir
          </button>}
        </div>}
      {error && <p className={s.error} role="alert" id={key + "-error"}>{error}</p>}
    </div>;
  }

  return <form className={s.editor} action={data => action(photo.attach(data))} noValidate onSubmit={event => {
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (submitter instanceof HTMLButtonElement && submitter.formNoValidate) return;
    const first = active.fields.find(key => productError(key, values));
    if (!first) return;
    event.preventDefault();
    setTouched(active.fields);
    const control = event.currentTarget.querySelector<HTMLElement>("#" + first + ", select[name='" + first + "']");
    control?.focus();
  }}>
    <input type="hidden" name="step" value={current} />
    {hidden.map(key => <input type="hidden" key={key} name={key} value={values[key] ?? ""} />)}
    <ProposalProgress current={current} steps={steps} />
    <div className={s.layout}>
      <fieldset className={styles.form} disabled={pending} aria-labelledby="product-step">
        <div className={s.title}>
          <h2 id="product-step" ref={heading} tabIndex={-1}>{headings[current]}</h2>
          <small role="status">{changed || photo.changed ? "Sin guardar" : initial && (saved ? <><Check aria-hidden />Guardado</> : "Borrador")}</small>
        </div>
        {current === 0 && <>
          {field("name", "Nombre del producto", "Ej. Bolso de cuero Siena", { max: 160 })}
          <PhotoInput photo={photo} label="Foto del producto" removable={!!photoId} cropSquare />
          <div className={s.pair}>
            <CategoryPicker options={categories ?? []} value={values.category ?? ""} error={errorFor("category")}
              onSelect={value => change("category", value)} />
            {field("sku", "Código SKU", "Ej. siena-01", { max: 64,
              help: "Identifica el producto en el inventario. Usa al menos 3 letras, números o guiones. Puedes generar un código a partir del nombre." })}
          </div>
          {field("description", "Descripción", "Materiales, acabados y detalles que lo hacen especial", {
            max: 2500, multiline: true, help: "Cuenta qué incluye el producto y cómo se usa. Esta descripción aparecerá en la tienda. Escribe al menos 10 caracteres.",
          })}
          <Variants initial={initial?.variants ?? "Estándar"} change={value => change("variants", value)} error={errorFor("variants")} />
        </>}
        {current === 1 && <>
          <div className={s.pair}>
            {field("priceCop", "Precio de venta", "120.000", { unit: "COP", help: "Precio por unidad en pesos colombianos, sin decimales. El envío se calcula aparte." })}
            {field("onHand", "Inventario", "12", { unit: "unid.", help: "Unidades físicas que tienes en la tienda. Si escribes 0, el producto quedará agotado." })}
          </div>
          <div>
            {field("leadTime", "Tiempo de preparación", "Ej. 5 días hábiles", { max: 80, help: "Tiempo que necesitas para dejar listo el pedido antes de entregarlo al transportador." })}
            <div className={s.times}>
              {prepTimes.map(time => <button key={time} type="button" aria-pressed={values.leadTime === time}
                onClick={() => change("leadTime", time)}>{time}</button>)}
            </div>
          </div>
        </>}
        {current === 2 && <>
          <div className={s.pair}>
            {field("weightKg", "Peso del producto", "0,75", { unit: "kg", help: "Pesa solo el artículo. Si la báscula marca 750 gramos, escribe 0,75 kg." })}
            {field("packedWeightKg", "Peso con empaque", "0,90", { unit: "kg", help: "Pesa el paquete cerrado con el producto, la caja y el material de protección." })}
          </div>
          <div>
            <div className={s.line}>Medidas del paquete<FieldHelp label="las medidas">Mide la caja cerrada por fuera en centímetros. El largo es el lado más largo de la base.</FieldHelp></div>
            <div className={s.dimensions}>
              {field("lengthCm", "Largo", "35", { unit: "cm" })}
              {field("widthCm", "Ancho", "25", { unit: "cm" })}
              {field("heightCm", "Alto", "15", { unit: "cm" })}
            </div>
          </div>
          {!direct && field("reason", "Motivo de la solicitud", "Explica por qué quieres añadir este producto", {
            max: 500, multiline: true, help: "El equipo que revisa el catálogo verá este mensaje. Escribe al menos 10 caracteres.",
          })}
        </>}
        {state.error && <p className={s.error} role="alert">{state.error}</p>}
        <div className={s.actions}>
          <button className="btn primary" name="intent" value={review ? "preview" : "next"}>
            {pending ? "Guardando…" : review ? direct ? "Revisar producto" : "Revisar propuesta" : "Guardar y continuar"}<ArrowRight aria-hidden />
          </button>
          {current > 0 && <button name="intent" value="back" formNoValidate><ArrowLeft aria-hidden />Anterior</button>}
          <button name="intent" value="save" formNoValidate><Save aria-hidden />Guardar borrador</button>
        </div>
      </fieldset>
      <ProductSummary values={values} step={current} focus={focus} />
    </div>
  </form>;
}

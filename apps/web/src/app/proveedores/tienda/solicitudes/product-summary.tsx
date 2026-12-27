import { Circle, CircleCheck, Tag } from "lucide-react";
import { money } from "../../../../data/market";
import { productError, type ProductValues } from "./product-fields";
import s from "./editor.module.css";

function Parcel({ values, focus }: { values: ProductValues; focus: string }) {
  const label = (key: string, fallback: string) => productError(key, values) ? fallback : values[key].replace(".", ",") + " cm";
  return <svg className={s.parcel} viewBox="0 0 280 200" role="img" aria-label="Guía de medidas del paquete">
    <g stroke="currentColor" strokeLinejoin="round" strokeWidth="1.3">
      <path fill="#f3dfc6" d="M38 53 113 22 233 59 158 92Z" />
      <path fill="#e5bf97" d="M38 53 158 92 158 163 38 122Z" />
      <path fill="#c99565" d="M158 92 233 59 233 129 158 163Z" />
      <path fill="#fff4dc" strokeWidth=".7" d="M68 40 188 79 188 100 203 93 203 72 83 34Z" />
      <path fill="#fff8ed" stroke="none" d="M54 76 91 88 91 111 54 99Z" />
      <path d="M60 84 78 90 M60 89 85 97" />
    </g>
    <g data-active={focus === "lengthCm"} transform="translate(34 133) rotate(19)">
      <path d="M0 -4V4 M0 0H127 M127 -4V4" /><text x="64" y="16">{label("lengthCm", "Largo")}</text>
    </g>
    <g data-active={focus === "widthCm"} transform="translate(165 173) rotate(-24)">
      <path d="M0 -4V4 M0 0H82 M82 -4V4" /><text x="41" y="16">{label("widthCm", "Ancho")}</text>
    </g>
    <g data-active={focus === "heightCm"} transform="translate(246 129) rotate(-90)">
      <path d="M0 -4V4 M0 0H70 M70 -4V4" /><text x="35" y="16">{label("heightCm", "Alto")}</text>
    </g>
  </svg>;
}

export function ProductSummary({ values, step, focus }: {
  values: ProductValues; step: number; focus: string;
}) {
  const shipping = step === 2;
  const price = !productError("priceCop", values);
  const stock = !productError("onHand", values);
  const checklist = [
    ["name", "Nombre"], ["category", "Categoría"], ["sku", "Código SKU"], ["description", "Descripción"],
    ...(values.variants !== "Estándar" ? [["variants", "Variantes"]] : []),
  ];
  return <aside className={s.summary} aria-label="Resumen del producto">
    {shipping ? <Parcel values={values} focus={focus} /> :
      <div className={s.tag}><Tag aria-hidden />{values.category || "Resumen de la ficha"}</div>}
    {values.name?.trim() && <strong>{values.name.trim()}</strong>}
    {values.sku && <small>SKU {values.sku.toLowerCase()}</small>}
    {!shipping && values.description && <p>{values.description}</p>}
    {step === 0 && <ul className={s.checklist}>
      {checklist.map(([key, label]) => {
        const missing = !!productError(key, values);
        return <li key={key}>{missing ? <Circle aria-label="Pendiente" /> : <CircleCheck aria-label="Listo" />}{label}</li>;
      })}
    </ul>}
    {(price || stock || values.leadTime || values.variants && values.variants !== "Estándar") && <dl>
      {price && <><dt>Precio</dt><dd>{money(Number(values.priceCop))}</dd></>}
      {stock && <><dt>Inventario</dt><dd>{values.onHand === "0" ? "Agotado" : values.onHand + (values.onHand === "1" ? " unidad" : " unidades")}</dd></>}
      {values.leadTime && <><dt>Preparación</dt><dd>{values.leadTime}</dd></>}
      {values.variants && values.variants !== "Estándar" && <><dt>Opciones</dt><dd>{values.variants.split(",").join(", ")}</dd></>}
    </dl>}
  </aside>;
}

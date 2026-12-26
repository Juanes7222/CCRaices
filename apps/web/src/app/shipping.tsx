import Image from "next/image";
import { useLayoutEffect, useRef, useState, type SubmitEvent } from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import type { Carrier, ShippingQuote } from "@ccraices/shared/shipping";
import { money, storeGroup, type CartLine, type Product, type Shop } from "../data/market";
import { registerQuote } from "./quote-action";

const carriers: Record<Carrier, string> = {
  "Servientrega": "https://www.servientrega.com/wps/portal/cotizador",
  "Inter Rapidísimo": "https://www3.interrapidisimo.com/SitioCotizador/",
  "Coordinadora": "https://ws.coordinadora.com/cotizadorfp/",
};
const kilos = new Intl.NumberFormat("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 3 }).format;
type Group = ReturnType<typeof storeGroup>;

export function Shipping({ shop, lines, products }: { shop: Shop; lines: CartLine[]; products: Product[] }) {
  const group = storeGroup(shop, lines, products);
  if (!group.length || group.some(({ item }) => !item.weight || !item.packedWeight)) {
    return <><h2 id="panel-title" tabIndex={-1}>Envío pendiente</h2>
      <p>Faltan datos para calcular el peso de este pedido. Vuelve al carrito para revisarlo.</p></>;
  }
  const snapshot = group.map(({ item, line }) => [line, item.price, item.weight, item.packedWeight]);
  return <ShippingForm key={JSON.stringify(snapshot)} group={group} shop={shop} />;
}

function ShippingForm({ shop, group }: { shop: Shop; group: Group }) {
  const [carrier, setCarrier] = useState<Carrier>("Servientrega");
  const [quote, setQuote] = useState<ShippingQuote>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [freight, setFreight] = useState("");
  const [reference, setReference] = useState("");
  const [needsNewRate, setNeedsNewRate] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const lines = group.map(({ line, item }) => ({
    sku: line.sku, variant: line.variant, count: line.count,
    price: item.price, weight: item.weight!, packedWeight: item.packedWeight!,
  }));
  const subtotal = lines.reduce((sum, line) => sum + line.count * line.price, 0);
  const totalKg = (field: "weight" | "packedWeight") =>
    lines.reduce((sum, line) => sum + line.count * Math.round(Number(line[field]) * 1000), 0) / 1000;

  useLayoutEffect(() => {
    title.current?.closest("dialog")?.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, [quote]);

  function resetFreight() {
    if (freight || reference) setNeedsNewRate(true);
    setFreight("");
    setReference("");
    setError("");
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? "").trim();
    const dimensions = ["length", "width", "height"].map(value);
    if (dimensions.some(Boolean) && !dimensions.every(Boolean)) {
      setError("Completa las tres medidas del paquete o deja las tres en blanco.");
      return;
    }
    const [length, width, height] = dimensions.map(Number);
    setPending(true);
    setError("");
    try {
      const result = await registerQuote({
        storeId: shop.id, lines, carrier,
        department: value("department"), municipality: value("municipality"),
        parcels: Number(value("parcels")) || undefined,
        declaredCop: Number(value("declaredCop")) || undefined,
        dimensionsCm: length ? { length, width, height } : undefined,
        freightCop: Number(freight), reference: reference.trim() || undefined,
      });
      if ("error" in result) setError(result.error);
      else setQuote(result.quote);
    } catch {
      setError("No pudimos conectar con la tienda. Revisa tu conexión y vuelve a intentarlo.");
    } finally {
      setPending(false);
    }
  }

  return <div className="shipping">
    <h2 id="panel-title" tabIndex={-1} ref={title}>{quote ? "Resumen del envío" : "Envío de " + shop.name}</h2>
    <small className="shipping-origin">Origen de prueba en {quote?.origin ?? "Cartago, Valle del Cauca"}</small>
    {group.map(({ item, line }) => <div className="shipment-item" key={line.sku + line.variant}>
      {item.image && <Image src={item.image} width={54} height={54} alt="" unoptimized />}
      <div>{item.name}
        <small>{line.count} × {money(item.price)}</small>
      </div>
      {group.length > 1 && <strong>{money(item.price * line.count)}</strong>}
    </div>)}
    <div className="shipment-weight">
      <span>Peso empacado aprox. <b>{kilos(quote ? quote.packedGrams / 1000 : totalKg("packedWeight"))} kg</b></span>
      <span>Subtotal <b>{money(quote?.subtotalCop ?? subtotal)} COP</b></span>
    </div>
    <details className="explanation" key={quote?.id ?? "estimate"}>
      <summary>Pesos y preparación</summary>
      {group.map(({ item, line }) => <div className="shipment-breakdown" key={line.sku + line.variant}>
        <strong>{item.name} ({line.variant})</strong>
        <dl>
          <dt>Peso por unidad</dt><dd>{kilos(Number(item.weight))} kg</dd>
          <dt>Con empaque</dt><dd>{kilos(Number(item.packedWeight))} kg</dd>
          {item.leadTime && <><dt>Preparación</dt><dd>{item.leadTime}</dd></>}
        </dl>
      </div>)}
      <dl><dt>Peso neto total</dt><dd>{kilos(quote ? quote.netGrams / 1000 : totalKg("weight"))} kg</dd></dl>
      <p>Los pesos indicados son aproximados, tanto del producto como del producto empacado. El peso y las dimensiones definitivos se verifican al preparar el envío. El costo de envío lo determina la transportadora según su tarifa, origen, destino y características del paquete.</p>
    </details>

    <form hidden={!!quote} onSubmit={submit} autoComplete="off">
      <fieldset disabled={pending} onChange={resetFreight}>
        <legend>Destino</legend>
        <div className="shipment-fields">
          <label>Departamento<input name="department" minLength={2} maxLength={80} required /></label>
          <label>Municipio<input name="municipality" minLength={2} maxLength={80} required /></label>
        </div>
        <details className="explanation">
          <summary>Medidas, bultos y valor declarado</summary>
          <small>Completa estos datos si la transportadora los pide. Si las piezas viajan juntas, la tienda debe revisar las medidas y el peso del paquete.</small>
          <div className="shipment-fields">
            <label>Largo (cm)<input type="number" name="length" min="0.01" step="0.01" max="10000" /></label>
            <label>Ancho (cm)<input type="number" name="width" min="0.01" step="0.01" max="10000" /></label>
            <label>Alto (cm)<input type="number" name="height" min="0.01" step="0.01" max="10000" /></label>
            <label>Bultos<input type="number" name="parcels" min="1" max="9999" /></label>
            <label>Valor declarado (COP)<input type="number" name="declaredCop" min="1" max="999999999999" /></label>
          </div>
        </details>
        <div className="shipment-fields">
          <label>Transportadora<select value={carrier} onChange={(e) => setCarrier(e.target.value as Carrier)}>
            {Object.keys(carriers).map((name) => <option key={name}>{name}</option>)}
          </select></label>
          <a className="btn quote-link" href={carriers[carrier]} target="_blank" rel="noopener noreferrer" aria-describedby="carrier-help">
            Cotizar envío <ArrowUpRight aria-hidden="true" />
          </a>
        </div>
        <small id="carrier-help">Confirma la cobertura en la nueva pestaña. Si el enlace falla, elige otra transportadora.</small>
      </fieldset>
      <fieldset disabled={pending}>
        <legend>Tarifa del cotizador</legend>
        {needsNewRate && <small role="status">Vuelve a consultar el envío antes de ingresar el nuevo valor.</small>}
        <div className="shipment-fields">
          <label>Envío (COP)<input type="text" inputMode="numeric" pattern="[0-9]*[1-9][0-9]*" maxLength={12}
            title="Usa pesos enteros mayores que cero, sin puntos ni comas" required placeholder="Sin puntos ni comas"
            value={freight} onChange={(e) => { setFreight(e.target.value); setNeedsNewRate(false); setError(""); }} /></label>
          <label>Referencia (opcional)<input maxLength={80} value={reference} onChange={(e) => { setReference(e.target.value); setError(""); }} /></label>
        </div>
        {error && <p role="alert">{error}</p>}
        <small>Usa datos de prueba. El flete se registra sin verificación automática.</small>
        <button className="btn primary" disabled={pending}>{pending ? "Verificando pedido…" : "Revisar total"} <ArrowRight /></button>
      </fieldset>
    </form>
    {quote && <section className="shipment-summary">
      <h3>{quote.municipality}, {quote.department}</h3>
      <div>Envío con {quote.carrier} <strong>{money(quote.freightCop)} COP</strong></div>
      <div>Total estimado <strong>{money(quote.totalCop)} COP</strong></div>
      <small>Flete sin verificar. Esta demostración no genera pedidos ni cobros.</small>
      <details className="explanation">
        <summary>Datos de la cotización</summary>
        <dl>
          <dt>Tienda</dt><dd>{shop.name}</dd>
          {quote.reference && <><dt>Referencia</dt><dd>{quote.reference}</dd></>}
          {quote.dimensionsCm && <><dt>Medidas</dt><dd>{quote.dimensionsCm.length} × {quote.dimensionsCm.width} × {quote.dimensionsCm.height} cm</dd></>}
          {quote.parcels && <><dt>Bultos</dt><dd>{quote.parcels}</dd></>}
          {quote.declaredCop && <><dt>Valor declarado</dt><dd>{money(quote.declaredCop)} COP</dd></>}
          <dt>Cotización</dt><dd>{quote.id}</dd>
        </dl>
      </details>
      <button className="btn primary" onClick={() => { resetFreight(); setQuote(undefined); }}>Volver a cotizar</button>
    </section>}
  </div>;
}

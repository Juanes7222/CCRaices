import Image from "next/image";
import { productThumbnail } from "./media/product-thumbnail";
import { useLayoutEffect, useRef, useState, type SubmitEvent } from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { useRouter } from "next/navigation";
import departments from "@ccraices/shared/colombia.json";
import type { OrderReceipt } from "@ccraices/shared/orders";
import type { Carrier, ShippingQuote } from "@ccraices/shared/shipping";
import { money, storeGroup, type CartLine, type Product, type Shop } from "../data/market";
import { confirmOrder, registerQuote } from "./quote-action";
import { AccountForm } from "./account-form";
import { StoreLink } from "./store-link";

const carriers: Record<Carrier, string> = {
  "Servientrega": "https://www.servientrega.com/wps/portal/cotizador",
  "Inter Rapidísimo": "https://www3.interrapidisimo.com/SitioCotizador/",
  "Coordinadora": "https://ws.coordinadora.com/cotizadorfp/",
};
const kilos = new Intl.NumberFormat("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 3 }).format;
type Group = ReturnType<typeof storeGroup>;
type Confirmation = {
  signedIn: boolean;
  onConfirming: (pending: boolean) => void;
  onConfirmed: (order: OrderReceipt, quote: ShippingQuote) => void;
};

export function Shipping({ shop, lines, products, ...confirmation }: Confirmation & { shop: Shop; lines: CartLine[]; products: Product[] }) {
  const group = storeGroup(shop, lines, products);
  if (!group.length || group.some(({ item }) => !item.weight || !item.packedWeight)) {
    return <><h2 id="panel-title" tabIndex={-1}>Envío pendiente</h2>
      <p>Faltan datos para calcular el peso de este pedido. Vuelve al carrito para revisarlo.</p></>;
  }
  const snapshot = group.map(({ item, line }) => [
    line.storeId, line.sku, line.variant, line.count, item.price, item.weight, item.packedWeight,
  ]);
  return <ShippingForm key={JSON.stringify(snapshot)} group={group} shop={shop} {...confirmation} />;
}

function ShippingForm({ shop, group, signedIn, onConfirming, onConfirmed }: Confirmation & { shop: Shop; group: Group }) {
  const router = useRouter();
  const [carrier, setCarrier] = useState<Carrier>("Servientrega");
  const [quote, setQuote] = useState<ShippingQuote>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [address, setAddress] = useState({ line: "", details: "" });
  const [confirming, setConfirming] = useState(false);
  const [departmentCode, setDepartmentCode] = useState("");
  const [municipalityCode, setMunicipalityCode] = useState("");
  const department = departments.find(({ code }) => code === departmentCode);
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

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? "").trim();
    const addressLine = value("addressLine");
    if (addressLine.length < 6) {
      setError("Escribe la dirección de entrega de prueba.");
      return;
    }
    const dimensions = ["length", "width", "height"].map(value);
    if (dimensions.some(Boolean) && !dimensions.every(Boolean)) {
      setError("Completa las tres medidas del paquete o deja las tres en blanco.");
      return;
    }
    const [length, width, height] = dimensions.map(Number);
    setPending(true);
    setError("");
    setNotice("");
    try {
      const result = await registerQuote({
        storeId: shop.id, lines, carrier,
        departmentCode, municipalityCode,
        parcels: Number(value("parcels")) || undefined,
        declaredCop: Number(value("declaredCop")) || undefined,
        dimensionsCm: length ? { length, width, height } : undefined,
      });
      if ("error" in result) setError(result.error);
      else {
        setAddress({ line: addressLine, details: value("addressDetails") });
        setQuote(result.quote);
      }
    } catch {
      setError("No pudimos conectar con la tienda. Revisa tu conexión y vuelve a intentarlo.");
    } finally {
      setPending(false);
    }
  }

  async function confirm(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!quote || confirming || !new FormData(event.currentTarget).has("acceptedDemoConditions")) return;
    setError("");
    setConfirming(true);
    onConfirming(true);
    try {
      const result = await confirmOrder({
        quoteId: quote.id,
        addressLine: address.line,
        addressDetails: address.details || undefined,
        acceptedDemoConditions: true,
      });
      if ("error" in result) {
        setError(result.error);
        if (result.status === 401) router.refresh();
      } else if ("quote" in result) {
        setQuote(result.quote);
        setNotice(result.notice);
      } else onConfirmed(result.order, quote);
    } catch {
      setError("No pudimos recibir la confirmación. Reintenta con el mismo resumen.");
    } finally {
      setConfirming(false);
      onConfirming(false);
    }
  }

  return <div className="shipping">
    <h2 id="panel-title" tabIndex={-1} ref={title}>{quote ? "Revisa tu pedido" : "Envío de " + shop.name}</h2>
    {notice && <p role="status" className="quote-notice">{notice}</p>}
    <small className="shipping-origin">Origen de prueba en {quote?.origin ?? "Cartago, Valle del Cauca"}</small>
    {group.map(({ item, line }, index) => {
      const price = quote?.lines[index].price ?? item.price;
      return <div className="shipment-item" key={line.sku + line.variant}>
        {item.image && <Image src={productThumbnail(item.image)} width={54} height={54} alt="" unoptimized />}
        <div>{item.name}
          <small>{line.variant} ({line.count} × {money(price)})</small>
        </div>
        {group.length > 1 && <strong>{money(price * line.count)}</strong>}
      </div>;
    })}
    <div className="shipment-weight">
      <span>Peso empacado aprox. <b>{kilos(quote ? quote.packedGrams / 1000 : totalKg("packedWeight"))} kg</b></span>
      <span>Subtotal <b>{money(quote?.subtotalCop ?? subtotal)} COP</b></span>
    </div>
    <details className="explanation" key={quote?.id ?? "estimate"}>
      <summary>Pesos y preparación</summary>
      {group.map(({ item, line }, index) => <div className="shipment-breakdown" key={line.sku + line.variant}>
        <strong>{item.name} ({line.variant})</strong>
        <dl>
          <dt>Peso por unidad</dt><dd>{kilos(Number(quote?.lines[index].weight ?? item.weight))} kg</dd>
          <dt>Con empaque</dt><dd>{kilos(Number(quote?.lines[index].packedWeight ?? item.packedWeight))} kg</dd>
          {item.leadTime && <><dt>Preparación</dt><dd>{item.leadTime}</dd></>}
        </dl>
      </div>)}
      <dl><dt>Peso neto total</dt><dd>{kilos(quote ? quote.netGrams / 1000 : totalKg("weight"))} kg</dd></dl>
      <p>Los pesos indicados son aproximados, tanto del producto como del producto empacado. El peso y las dimensiones definitivos se verifican al preparar el envío.</p>
    </details>

    <form hidden={!!quote} onSubmit={submit} autoComplete="off">
      <fieldset disabled={pending} onChange={() => setError("")}>
        <legend>Destino</legend>
        <div className="shipment-fields">
          <label>Departamento
            <select name="departmentCode" value={departmentCode} required onChange={(event) => {
              setDepartmentCode(event.target.value);
              setMunicipalityCode("");
            }}>
              <option value="">Selecciona un departamento</option>
              {departments.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
            </select>
          </label>
          <label>Municipio
            <select name="municipalityCode" value={municipalityCode} required disabled={!department}
              onChange={(event) => setMunicipalityCode(event.target.value)}>
              <option value="">{department ? "Selecciona un municipio" : "Elige primero el departamento"}</option>
              {department?.municipalities.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
            </select>
          </label>
        </div>
        <div className="shipment-fields delivery-fields">
          <label>Dirección de entrega
            <input name="addressLine" required minLength={6} maxLength={160} placeholder="Calle 10 # 12-34" />
          </label>
          <label>Complemento (opcional)
            <input name="addressDetails" maxLength={160} placeholder="Apartamento, barrio o referencia" />
          </label>
        </div>
        <small>Usa una dirección ficticia para este pedido de prueba.</small>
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
        <details className="explanation">
          <summary>Transportadora</summary>
          <div className="shipment-fields">
            <label>Transportadora<select value={carrier} onChange={(event) => setCarrier(event.target.value as Carrier)}>
              {Object.keys(carriers).map((name) => <option key={name}>{name}</option>)}
            </select></label>
            <a className="btn quote-link" href={carriers[carrier]} target="_blank" rel="noopener noreferrer">
              Consultar cobertura <ArrowUpRight aria-hidden="true" />
            </a>
          </div>
        </details>
        {error && <p role="alert">{error}</p>}
        <button className="btn primary" disabled={pending}>{pending ? "Verificando pedido…" : "Revisar total"} <ArrowRight /></button>
      </fieldset>
    </form>
    {quote && <section className="shipment-summary">
      <h3>{quote.municipality === quote.department ? quote.department : `${quote.municipality}, ${quote.department}`}</h3>
      <p className="delivery-preview"><strong>{address.line}</strong>{address.details && <small>{address.details}</small>}</p>
      <div>Envío con {quote.carrier} <strong>{money(quote.freightCop)} COP</strong></div>
      <div>Total estimado <strong>{money(quote.totalCop)} COP</strong></div>
      <small>Tarifa de envío definida por Raíces para esta demostración.</small>
      <details className="explanation">
        <summary>Datos de la cotización</summary>
        <dl>
          <dt>Tienda</dt><dd>{shop.name}</dd>
          {quote.dimensionsCm && <><dt>Medidas</dt><dd>{quote.dimensionsCm.length} × {quote.dimensionsCm.width} × {quote.dimensionsCm.height} cm</dd></>}
          {quote.parcels && <><dt>Bultos</dt><dd>{quote.parcels}</dd></>}
          {quote.declaredCop && <><dt>Valor declarado</dt><dd>{money(quote.declaredCop)} COP</dd></>}
          <dt>Cotización</dt><dd>{quote.id}</dd>
        </dl>
      </details>
      {signedIn ? <form key={quote.id} onSubmit={confirm}>
        <details className="explanation">
          <summary>Condiciones del pedido de prueba</summary>
          <p>Raíces guarda la dirección y los importes de este pedido de prueba. La reserva dura 30 minutos y vence automáticamente. El pedido de prueba no genera cobro ni despacho.</p>
        </details>
        <label className="order-acceptance">
          <input type="checkbox" name="acceptedDemoConditions" required disabled={confirming} />
          <span>Confirmo los datos y acepto las condiciones del pedido de prueba.</span>
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="btn primary" disabled={confirming}>{confirming ? "Guardando pedido…" : "Confirmar pedido de prueba"}</button>
      </form> : <details className="explanation order-sign-in">
        <summary>Inicia sesión para confirmar</summary>
        <AccountForm next="inline" compact />
      </details>}
      <button className="text-link edit-shipment" type="button" disabled={confirming}
        onClick={() => { setError(""); setNotice(""); setQuote(undefined); }}>Editar envío</button>
    </section>}
  </div>;
}

export function OrderConfirmation({ order, shopName, onClose }: { order: OrderReceipt; shopName: string; onClose: () => void }) {
  const expiresAt = new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota",
  }).format(new Date(order.stockHoldUntil));

  return <>
    <h2 id="panel-title" tabIndex={-1}>Pedido de prueba registrado</h2>
    <p>{shopName}</p>
    <section className="order-receipt" aria-label="Comprobante del pedido">
      <dl>
        <dt>Número de pedido</dt><dd>{order.id}</dd>
        <dt>Productos</dt><dd>{money(order.subtotalCop)} COP</dd>
        <dt>Envío</dt><dd>{money(order.freightCop)} COP</dd>
        <dt>Total confirmado</dt><dd>{money(order.totalCop)} COP</dd>
      </dl>
      <small>{order.status === "payment_approved" ? "Pago simulado aprobado."
        : order.status === "expired" ? "La reserva de este pedido ya venció."
        : `Reserva hasta el ${expiresAt} (hora de Colombia).`}</small>
    </section>
    <StoreLink className="btn primary receipt-link" href={"/mis-pedidos/" + order.id} onNavigate={onClose}>Ver pedido y pago <ArrowRight /></StoreLink>
    <button className="btn account-secondary" onClick={onClose}>Seguir comprando</button>
  </>;
}

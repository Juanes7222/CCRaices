import Image from "next/image";
import { productThumbnail } from "./media/product-thumbnail";
import { ProductPhotoTransition, StoreLink as Link } from "./store-link";
import { useState } from "react";
import { ArrowRight, Heart, Minus, Plus, Trash2 } from "lucide-react";
import type { CustomerProfile } from "@ccraices/shared/customers";
import { SavedCart } from "./saved-cart";
import { money, needsProposal, stockLeft, storeGroup, type CartLine, type Product, type Shop } from "../data/market";

type CatalogData = { stores: Shop[]; products: Product[] };

export function ProductDetail({ item, saved, onSave, lines, onAdd, full = false, onNavigate }: {
  item: Product; saved: boolean; onSave: () => void; lines: CartLine[]; onAdd: (lines: CartLine[]) => void; full?: boolean;
  onNavigate?: () => void;
}) {
  const [variant, setVariant] = useState(item.variants[0]);
  const [quantity, setQuantity] = useState(1);
  const remaining = stockLeft(item, lines);
  const count = Math.min(quantity, Math.max(1, remaining));
  const isSize = item.variants.some(v => /^(S|M|L|\d+)$/.test(v));
  function add() {
    if (remaining < count || needsProposal(variant)) return;
    const found = lines.find((line) => line.sku === item.sku && line.variant === variant);
    onAdd(found ? lines.map((line) => line === found ? { ...line, count: line.count + count } : line)
      : [...lines, { storeId: item.storeId, sku: item.sku, count, variant }]);
    setQuantity(1);
  }

  const photo = item.image && <Image className="purchase-photo" width={620} height={620} alt={item.name} src={item.image} loading="eager" unoptimized />;
  return <div className={full ? "purchase" : "purchase preview"}>
    {full && photo ? <ProductPhotoTransition sku={item.sku}>{photo}</ProductPhotoTransition> : photo}
    <div className="purchase-info">
      <Link href={"/tiendas/" + item.storeId} onNavigate={onNavigate} className="seller" back photoSku={full ? item.sku : undefined}>{item.shop.name}</Link>
      {full ? <h1>{item.name}</h1> : <h2 id="panel-title" tabIndex={-1}>{item.name}</h2>}
      <p className="price">{money(item.price)} COP</p>
      {item.color && <dl className="product-color"><dt>Color</dt><dd>{item.color}</dd></dl>}
      {item.variants.length > 1 && <fieldset className="variants">
        <legend>{isSize ? "Talla" : "Variante"}</legend>
        {item.variants.map(choice => <label key={choice}>
          <input type="radio" name={full ? "variant" : "preview-variant"} value={choice} checked={variant === choice} onChange={() => setVariant(choice)} />
          {choice}
        </label>)}
      </fieldset>}
      <small className="stock">{!remaining ? (item.stock ? "Ya tienes todas las unidades en el carrito" : "Agotado")
        : remaining === 1 ? "1 unidad disponible" : remaining + " unidades disponibles"}</small>
      <div className="buy">
        {needsProposal(variant) ? <small role="status">La tienda debe confirmar el precio y el plazo antes de agregar esta pieza.</small> : <>
          {remaining > 0 && <div className="stepper">
            <button aria-label="Restar una unidad" disabled={count === 1} onClick={() => setQuantity(count - 1)}><Minus /></button>
            <output aria-label="Cantidad">{count}</output>
            <button aria-label="Sumar una unidad" disabled={count >= remaining} onClick={() => setQuantity(count + 1)}><Plus /></button>
          </div>}
          <button className="btn primary" disabled={remaining <= 0} onClick={add}>{remaining > 0 ? "Agregar al carrito" : item.stock ? "Todo en el carrito" : "Agotado"}</button>
        </>}
        <button className="circle" aria-label="Favorito" aria-pressed={saved} onClick={onSave}><Heart /></button>
      </div>
      {item.leadTime && <small>Preparación en {item.leadTime}</small>}
      {full ? <details className="specifications explanation">
        <summary>Detalles del producto</summary>
        {item.description && <p>{item.description}</p>}
        <dl>
          {item.category && <><dt>Categoría</dt><dd>{item.category}</dd></>}
          <dt>SKU</dt><dd>{item.sku}</dd>
          {item.weight && <><dt>Peso estimado</dt><dd>{item.weight} kg</dd></>}
          {item.packedWeight && <><dt>Con empaque</dt><dd>{item.packedWeight} kg</dd></>}
        </dl>
        <small>El precio, la disponibilidad y el plazo son de prueba.</small>
      </details> : <Link href={"/productos/" + item.sku} onNavigate={onNavigate} className="text-link">Ver producto <ArrowRight /></Link>}
    </div>
  </div>;
}

export function Basket({ lines, stores, products, available, setLines, onNavigate, checkout, customer }: CatalogData & {
  lines: CartLine[]; available: boolean; setLines: (lines: CartLine[]) => void; onNavigate: () => void;
  customer?: CustomerProfile;
  checkout: (shop: Shop) => void;
}) {
  function change(target: CartLine, amount: number) {
    setLines(lines.map((line) => line === target ? { ...line, count: line.count + amount } : line).filter((line) => line.count > 0));
  }
  return <>
    <h2 id="panel-title" tabIndex={-1}>Carrito</h2>
    <p>{!available ? "El catálogo está temporalmente fuera de servicio." :
      lines.length ? "El envío se cotiza por tienda." : "Tu carrito está vacío."}</p>
    {stores.map((shop) => {
      const group = storeGroup(shop, lines, products);
      if (!group.length) return null;
      const subtotal = group.reduce((sum, { item, line }) => sum + item.price * line.count, 0);
      return <section key={shop.id} className="cart-group">
        <h3>{shop.name}</h3>
        {group.map(({ item, line }) => <div className="cart-item" key={line.sku + line.variant}>
          {item.image && <Image src={productThumbnail(item.image)} alt="" width={76} height={76} unoptimized />}
          <div>{item.name}<small>{line.variant}</small>
            <span className="unit-price">{money(item.price)} por unidad</span>
          </div>
          <div className="quantity">
            <button disabled={line.count === 1} onClick={() => change(line, -1)} aria-label={"Restar " + item.name}><Minus /></button>
            {line.count}
            <button disabled={stockLeft(item, lines) <= 0} onClick={() => change(line, 1)} aria-label={"Sumar " + item.name}><Plus /></button>
            <button onClick={() => change(line, -line.count)} aria-label={"Eliminar " + item.name}><Trash2 /></button>
          </div>
        </div>)}
        <div className="cart-checkout">
          <strong>Subtotal {money(subtotal)} COP</strong>
          {group.some(({ line }) => needsProposal(line.variant)) ?
            <small>Separa las piezas personalizadas hasta que la tienda confirme su precio.</small> :
            <button className="btn primary" onClick={() => checkout(shop)}>Comprar esta tienda <ArrowRight /></button>}
        </div>
      </section>;
    })}
    {lines.length > 0 && <small>Demostración sin pagos reales</small>}
    {available && (lines.length > 0 || customer) &&
      <SavedCart key={customer?.id ?? "guest"} customer={customer} lines={lines} products={products}
        setLines={setLines} onNavigate={onNavigate} />}
    <Link className={lines.length ? "btn text-link" : "btn primary"} href="/catalogo" onNavigate={onNavigate}>Explorar catálogo <ArrowRight /></Link>
    <Link className="text-link" href="/atencion-al-cliente" onNavigate={onNavigate}>Atención al cliente</Link>
  </>;
}

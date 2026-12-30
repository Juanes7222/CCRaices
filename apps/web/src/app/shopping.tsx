import Image from "next/image";
import { productThumbnail } from "./media/product-thumbnail";
import { ProductPhotoTransition, StoreLink as Link } from "./store-link";
import { coverPosition, WorkshopStamp } from "./workshop";
import { useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, Heart, Minus, Package, Plus, ShoppingBag, Trash2, X, ZoomIn } from "lucide-react";
import type { CustomerProfile } from "@ccraices/shared/customers";
import { SavedCart } from "./saved-cart";
import { money, needsProposal, stockLeft, storeGroup, type CartLine, type Product, type Shop } from "../data/market";

type CatalogData = { stores: Shop[]; products: Product[] };

function ProductPhoto({ item }: { item: Product }) {
  const modal = useRef<HTMLDialogElement>(null);
  if (!item.image) return <div className="purchase-photo waiting-photo"><WorkshopStamp shop={item.shop} />Imagen pendiente</div>;
  return <>
    <button type="button" className="enlarge-photo" aria-label={"Ampliar foto de " + item.name}
      aria-haspopup="dialog" onClick={() => modal.current?.showModal()}>
      <ProductPhotoTransition sku={item.sku}>
        <Image className="purchase-photo" width={620} height={620} alt={item.name} src={item.image} loading="eager" unoptimized />
      </ProductPhotoTransition>
      <span><ZoomIn /></span>
    </button>
    <dialog ref={modal} className="full-photo" aria-label={item.name} closedby="any">
      <Image src={item.image} width={1200} height={1200} unoptimized alt={item.name} />
      <button className="circle" aria-label="Cerrar foto" onClick={() => modal.current?.close()}><X /></button>
    </dialog>
  </>;
}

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

  return <div className={full ? "purchase product-page" : "purchase preview"}>
    {full ? <ProductPhoto item={item} /> : <div className="preview-art">
      {item.image ? <Image className="purchase-photo" width={620} height={620} alt={item.name} src={item.image} loading="eager" unoptimized />
        : <div className="purchase-photo waiting-photo"><WorkshopStamp shop={item.shop} />Imagen pendiente</div>}
      {item.image && <WorkshopStamp shop={item.shop} />}
    </div>}
    <div className="purchase-info">
      <Link href={"/tiendas/" + item.storeId} onNavigate={onNavigate} className="seller" back photoSku={full ? item.sku : undefined}>
        {item.shop.image ? <Image src={item.shop.image} alt="" width={44} height={48} unoptimized style={{ objectPosition: coverPosition(item.shop) }} /> : <WorkshopStamp shop={item.shop} />}
        <span>{item.shop.name}<small>{item.shop.category} · Local {item.shop.unit}</small></span>
        <ArrowUpRight />
      </Link>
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
      <small className="stock" data-available={remaining > 0}>{!remaining ? (item.stock ? "Ya tienes todas las unidades en el carrito" : "Agotado")
        : remaining === 1 ? "1 unidad disponible" : remaining + " unidades disponibles"}</small>
      <div className="buy">
        {needsProposal(variant) ? <small role="status">La tienda debe confirmar el precio y el plazo antes de agregar esta pieza.</small> : <>
          {remaining > 0 && <div className="stepper">
            <button aria-label="Restar una unidad" disabled={count === 1} onClick={() => setQuantity(count - 1)}><Minus /></button>
            <output aria-label="Cantidad">{count}</output>
            <button aria-label="Sumar una unidad" disabled={count >= remaining} onClick={() => setQuantity(count + 1)}><Plus /></button>
          </div>}
          <button className="btn primary" disabled={remaining <= 0} onClick={add}>{remaining > 0 && <ShoppingBag />}{remaining > 0 ? "Agregar al carrito" : item.stock ? "Todo en el carrito" : "Agotado"}</button>
        </>}
        <button className="circle" aria-label="Favorito" aria-pressed={saved} onClick={onSave}><Heart /></button>
      </div>
      {item.leadTime && <small className="lead-time"><Package />Preparación en {item.leadTime}</small>}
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
  const count = lines.reduce((sum, line) => sum + line.count, 0);
  return <div className="basket">
    {!count && available && <Image src="/imagenes/cesta.svg" alt="" width={144} height={108} unoptimized />}
    <div className="basket-title">
      <h2 id="panel-title" tabIndex={-1}>Carrito</h2>
      {count > 0 && <span aria-live="polite">{count} {count === 1 ? "unidad" : "unidades"}</span>}
    </div>
    <p>{!available ? "El catálogo está temporalmente fuera de servicio." :
      lines.length ? "Cada tienda prepara y envía su pedido por separado." : "Tu carrito está vacío."}</p>
    {stores.map((shop) => {
      const group = storeGroup(shop, lines, products);
      if (!group.length) return null;
      const subtotal = group.reduce((sum, { item, line }) => sum + item.price * line.count, 0);
      return <section key={shop.id} className="cart-group">
        <h3><Link href={"/tiendas/" + shop.id} onNavigate={onNavigate}>
          {shop.image ? <Image src={shop.image} alt="" width={40} height={44} unoptimized style={{ objectPosition: coverPosition(shop) }} /> : <WorkshopStamp shop={shop} />}
          {shop.name} <ArrowUpRight />
        </Link></h3>
        {group.map(({ item, line }) => <div className="cart-item" key={line.sku + line.variant}>
          {item.image ? <Image src={productThumbnail(item.image)} alt="" width={82} height={82} unoptimized /> : <WorkshopStamp shop={shop} />}
          <div className="cart-description">
            <Link href={"/productos/" + item.sku} onNavigate={onNavigate}>{item.name}</Link>
            <small>{line.variant}{item.color && " · " + item.color}</small>
            <small>{money(item.price)} por unidad</small>
          </div>
          <div className="quantity">
            <button disabled={line.count === 1} onClick={() => change(line, -1)} aria-label={"Restar " + item.name}><Minus /></button>
            <output aria-label={"Cantidad de " + item.name}>{line.count}</output>
            <button disabled={stockLeft(item, lines) <= 0} onClick={() => change(line, 1)} aria-label={"Sumar " + item.name}><Plus /></button>
          </div>
          <strong>{money(item.price * line.count)}</strong>
          <button className="remove-line" onClick={() => change(line, -line.count)} aria-label={"Eliminar " + item.name}><Trash2 /></button>
        </div>)}
        <div className="cart-checkout">
          <div aria-live="polite"><small>Subtotal</small><strong>{money(subtotal)} COP</strong></div>
          {group.some(({ line }) => needsProposal(line.variant)) ?
            <small>Separa las piezas personalizadas hasta que la tienda confirme su precio.</small> :
            <button className="btn primary" onClick={() => checkout(shop)}>Comprar esta tienda <ArrowRight /></button>}
        </div>
      </section>;
    })}
    {count > 0 && <small className="cart-demo">El envío se calcula en el siguiente paso. Compra de prueba sin cobros reales.</small>}
    {available && (lines.length > 0 || customer) &&
      <SavedCart key={customer?.id ?? "guest"} customer={customer} lines={lines} products={products}
        setLines={setLines} onNavigate={onNavigate} />}
    <div className="basket-links">
      <Link className={lines.length ? "btn text-link" : "btn primary"} href="/catalogo" onNavigate={onNavigate}>Explorar catálogo <ArrowRight /></Link>
      <Link className="text-link" href="/atencion-al-cliente" onNavigate={onNavigate}>Atención al cliente</Link>
    </div>
  </div>;
}

import Image from "next/image";
import { useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Heart, Minus, Plus, Search, Trash2 } from "lucide-react";
import { money, stockLeft, type CartLine, type Product, type Shop } from "../data/market";

type OpenProduct = { onProduct: (product: Product) => void };
type CatalogData = { stores: Shop[]; products: Product[] };

function ProductRows({ items, onProduct, inShop = false }: { items: Product[]; inShop?: boolean } & OpenProduct) {
  return <div className="rows">
    {items.map((item) => <button className="row" key={item.sku} onClick={() => onProduct(item)}>
      <span>{item.name}<small>{inShop ? item.category : item.shop.name}{item.stock === 0 && " · Agotado"}</small></span>
      <span className="row-price">{money(item.price)}</span><ChevronRight />
    </button>)}
  </div>;
}

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

export function Catalog({ stores, products, available, onProduct, active }: OpenProduct & CatalogData & { available: boolean; active: boolean }) {
  const [query, setQuery] = useState("");
  const [store, setStore] = useState("");
  const [category, setCategory] = useState("");
  const [order, setOrder] = useState("");
  const selected = products.filter((item) =>
    (!store || item.shop.id === store) && (!category || item.category === category)
    && normalize([item.name, item.sku, item.shop.name, item.shop.category, item.category, item.color].join(" ")).includes(normalize(query)));
  if (order === "low") selected.sort((a, b) => a.price - b.price);
  if (order === "high") selected.sort((a, b) => b.price - a.price);
  const categories = [...new Set(products.filter((item) => !store || item.shop.id === store)
    .map((item) => item.category).filter((name) => name !== null))].sort();
  if (!available) return <>
    <h2 id={active ? "panel-title" : undefined} tabIndex={-1}>Catálogo general</h2>
    <p>El catálogo está temporalmente fuera de servicio.</p>
    <a className="btn primary" href="/">Volver a intentar <ArrowRight /></a>
  </>;
  return <>
    <h2 id={active ? "panel-title" : undefined}>Catálogo general</h2>
    <div className="filters">
      <label className="search"><Search /><input type="search" placeholder="Buscar por producto, tienda o SKU" aria-label="Buscar productos" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      <select aria-label="Filtrar por tienda" value={store} onChange={(e) => { setStore(e.target.value); setCategory(""); }}>
        <option value="">Todas las tiendas</option>
        {stores.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
      <select aria-label="Filtrar por categoría" value={category} onChange={(e) => setCategory(e.target.value)}>
        <option value="">Todas las categorías</option>
        {categories.map((name) => <option key={name}>{name}</option>)}
      </select>
      <select aria-label="Ordenar por precio" value={order} onChange={(e) => setOrder(e.target.value)}>
        <option value="">Ordenar por</option><option value="low">Menor precio</option><option value="high">Mayor precio</option>
      </select>
    </div>
    <small role="status">{selected.length === 1 ? "1 producto" : selected.length + " productos"} · Precios de demostración</small>
    {selected.length === 0 && <p>{products.length ? "Prueba otra palabra o cambia los filtros." : "Aún no hay productos publicados."}</p>}
    <ProductRows items={selected} onProduct={onProduct} />
  </>;
}

export function ShopDetail({ shop, stores, products, onProduct, onChange }: {
  shop: Shop;
  onChange: (shop: Shop, step: 1 | -1) => void;
} & OpenProduct & CatalogData) {
  const index = stores.findIndex((item) => item.id === shop.id);
  const items = products.filter((item) => item.storeId === shop.id);
  const featured = items.find((item) => item.image);
  return <>
    <div className="tour-controls">
      <button className="circle" disabled={stores.length <= 1} onClick={() => onChange(stores[(index + stores.length - 1) % stores.length], -1)} aria-label="Tienda anterior"><ChevronLeft /></button>
      <div>
        <h2 tabIndex={-1} id="panel-title">{shop.name}</h2>
        <small>Local {shop.unit} · {shop.category}</small>
      </div>
      <button className="circle" disabled={stores.length <= 1} onClick={() => onChange(stores[(index + 1) % stores.length], 1)} aria-label="Tienda siguiente"><ChevronRight /></button>
    </div>
    <div className="shop-feature">
      {shop.image && <Image width={340} height={340} alt="" src={shop.image} unoptimized />}
      <div>{shop.story && <h3>{shop.story}</h3>}{(shop.text || shop.description) && <p>{shop.text || shop.description}</p>}
        {featured && <button className="text-link" onClick={() => onProduct(featured)}>Ver producto destacado <ArrowRight /></button>}
      </div>
    </div>
    <h3>Catálogo de la tienda</h3>
    {!items.length && <p>Aún no hay productos publicados.</p>}
    <ProductRows items={items} onProduct={onProduct} inShop />
  </>;
}

export function ProductDetail({ item, saved, onSave, lines, onAdd }: {
  item: Product; saved: boolean; onSave: () => void; lines: CartLine[]; onAdd: (lines: CartLine[]) => void;
}) {
  const [variant, setVariant] = useState(item.variants[0]);
  const remaining = stockLeft(item, lines);
  function add() {
    if (remaining <= 0) return;
    const found = lines.find((line) => line.sku === item.sku && line.variant === variant);
    onAdd(found ? lines.map((line) => line === found ? { ...line, count: line.count + 1 } : line)
      : [...lines, { sku: item.sku, count: 1, variant }]);
  }
  return <>
    <div className="shop-feature product-detail">
      {item.image && <Image width={420} height={420} alt={item.name} src={item.image} unoptimized />}
      <div>
        <small>{item.shop.name}</small>
        <h2 id="panel-title" tabIndex={-1}>{item.name}</h2>
        <p className="price">{money(item.price)} COP</p>
        {item.color && <p>Color · {item.color}</p>}
        <label>Variante<select value={variant} onChange={(event) => setVariant(event.target.value)}>
          {item.variants.map((choice) => <option key={choice}>{choice}</option>)}
        </select></label>
        <small className="stock">{item.stock === 0 ? "Agotado" : item.stock === 1 ? "1 unidad disponible" : `${item.stock} unidades disponibles`}</small>
        <div className="buy">
          <button className="btn primary" disabled={remaining <= 0} onClick={add}>{remaining > 0 ? "Agregar al carrito" : item.stock ? "Todo en el carrito" : "Agotado"}</button>
          <button className="circle" aria-label="Favorito" aria-pressed={saved} onClick={onSave}><Heart /></button>
        </div>
        <small>{item.leadTime && `Preparación en ${item.leadTime}. `}Envío por cotizar.</small>
      </div>
    </div>
    <details className="specifications">
      <summary>Detalles del producto</summary>
      {item.description && <p>{item.description}</p>}
      <dl>
        {item.category && <><dt>Categoría</dt><dd>{item.category}</dd></>}
        <dt>SKU</dt><dd>{item.sku}</dd>
        {item.weight && <><dt>Peso</dt><dd>{item.weight} kg</dd></>}
        {item.packedWeight && <><dt>Con empaque</dt><dd>{item.packedWeight} kg</dd></>}
      </dl>
    </details>
    <small>Precio, disponibilidad y plazo de demostración.</small>
  </>;
}

export function Basket({ lines, stores, products, available, setLines, browse }: CatalogData & {
  lines: CartLine[]; available: boolean; setLines: (lines: CartLine[]) => void; browse: () => void;
}) {
  function change(target: CartLine, amount: number) {
    setLines(lines.map((line) => line === target ? { ...line, count: line.count + amount } : line).filter((line) => line.count > 0));
  }
  return <>
    <h2 id="panel-title" tabIndex={-1}>Carrito</h2>
    <p>{!available ? "El catálogo está temporalmente fuera de servicio." :
      lines.length ? "Cada tienda prepara y envía su propio pedido." : "Tu carrito está vacío."}</p>
    {stores.map((shop) => {
      const group = lines.flatMap((line) => {
        const item = products.find((product) => product.sku === line.sku && product.storeId === shop.id);
        return item ? [{ line, item }] : [];
      });
      if (!group.length) return null;
      const subtotal = group.reduce((sum, { item, line }) => sum + item.price * line.count, 0);
      return <section key={shop.id} className="cart-group">
        <h3>{shop.name}</h3>
        {group.map(({ item, line }) => <div className="row" key={line.sku + line.variant}>
          <span>{item.name}<small>{line.variant} · {money(item.price)} c/u</small></span>
          <div className="quantity">
            <button disabled={line.count === 1} onClick={() => change(line, -1)} aria-label={"Restar " + item.name}><Minus /></button>
            {line.count}
            <button disabled={stockLeft(item, lines) <= 0} onClick={() => change(line, 1)} aria-label={"Sumar " + item.name}><Plus /></button>
            <button onClick={() => change(line, -line.count)} aria-label={"Eliminar " + item.name}><Trash2 /></button>
          </div>
        </div>)}
        <strong>Subtotal {money(subtotal)} COP</strong>
      </section>;
    })}
    {lines.length > 0 && <small>Flete por cotizar · Pagos deshabilitados en la demostración</small>}
    <button className="btn primary" onClick={browse}>Explorar catálogo <ArrowRight /></button>
  </>;
}

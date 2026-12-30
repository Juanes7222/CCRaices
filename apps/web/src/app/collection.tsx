import Image from "next/image";
import { productThumbnail } from "./media/product-thumbnail";
import { ProductPhotoTransition, StoreLink as Link } from "./store-link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowRight, ChevronLeft, ChevronRight, Heart, Search, ShoppingBag } from "lucide-react";
import { money, type CartLine, type Product, type Shop } from "../data/market";
import { StoreBanner, workshopColors, WorkshopStamp } from "./workshop";
import { ProductDetail } from "./shopping";

export type Actions = {
  favorites: string[];
  toggleFavorite: (sku: string) => void;
  preview: (item: Product) => void;
};

function Trail({ children }: { children: ReactNode }) {
  return <nav className="trail" aria-label="Ruta de navegación">
    <Link href="/" back>Inicio</Link><ChevronRight />{children}
  </nav>;
}

export function StoreDirectory({ stores }: { stores: Shop[] }) {
  return <section className="commerce">
    <Trail>Nuestras tiendas</Trail>
    <h1>Nuestras tiendas</h1>
    <div className="store-list">
      {stores.map((shop, index) => <Link key={shop.id} href={"/tiendas/" + shop.id} style={workshopColors(shop)}>
        {shop.image && <Image width={520} height={360} src={shop.image} alt="" loading={index < 4 ? "eager" : "lazy"} unoptimized />}
        <h2>{shop.name} <ArrowRight /></h2>
        <small className="shop-info"><span>{shop.category}</span><span>Local {shop.unit}</span></small>
        {shop.description && <p className="shop-description">{shop.description}</p>}
      </Link>)}
    </div>
    {!stores.length && <p>Aún no hay tiendas publicadas.</p>}
  </section>;
}

const storyImages: Record<string, string> = {
  "/imagenes/fachadas/ruben.webp": "/imagenes/cuero.webp",
  "/imagenes/fachadas/juan.webp": "/imagenes/bastidor.webp",
  "/imagenes/fachadas/laura.webp": "/imagenes/tejido.webp",
};

function StoreCover({ shop, stores }: { shop: Shop; stores: Shop[] }) {
  const index = stores.findIndex(s => s.id === shop.id);
  const neighbor = (step: number) => stores[(index + step + stores.length) % stores.length];
  return <>
    <Trail><Link href="/tiendas" back>Tiendas</Link><ChevronRight />{shop.name}</Trail>
    <StoreBanner shop={shop} links={<>
      {shop.text && <a href="#historia">Nuestra historia <ArrowDown /></a>}
      <Link href="/atencion-al-cliente">Atención al cliente <ArrowRight /></Link>
    </>}>
      {stores.length > 1 && <nav aria-label="Recorrer tiendas">
        <Link className="circle" aria-label="Tienda anterior" title={neighbor(-1).name} href={"/tiendas/" + neighbor(-1).id} back><ChevronLeft /></Link>
        <Link className="circle" aria-label="Tienda siguiente" title={neighbor(1).name} href={"/tiendas/" + neighbor(1).id}><ChevronRight /></Link>
      </nav>}
    </StoreBanner>
  </>;
}

function ProductGrid(props: Actions & { items: Product[]; inStore: boolean }) {
  return <div className="collection-grid"><ProductCards {...props} eager /></div>;
}

export function ProductCards({ items, inStore, eager, favorites, toggleFavorite, preview }: Actions & {
  items: Product[]; inStore?: boolean; eager?: boolean;
}) {
  return items.map((item, index) => <article key={item.sku} className="piece">
    <Link href={"/productos/" + item.sku} photoSku={item.sku} prefetch={false}>
      <ProductPhotoTransition sku={item.sku}>
        <div className="piece-image">
          {item.image ? <Image src={productThumbnail(item.image)} alt="" width={440} height={440} loading={eager && index < 4 ? "eager" : "lazy"} unoptimized /> : <div className="waiting-photo"><WorkshopStamp shop={item.shop} />Imagen pendiente</div>}
          {!item.stock && <span>Agotado</span>}
        </div>
      </ProductPhotoTransition>
      {!inStore && <small>{item.shop.name}</small>}
      <h3>{item.name}</h3>
      <p>{money(item.price)}</p>
    </Link>
    <button className="circle save" aria-label={"Favorito, " + item.name} aria-pressed={favorites.includes(item.sku)}
      onClick={() => toggleFavorite(item.sku)}><Heart /></button>
    <button className="quick-buy" aria-label={"Vista rápida de " + item.name} title="Vista rápida" onClick={() => preview(item)}>
      <ShoppingBag /></button>
  </article>);
}

const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function Collection({ products, stores, shop, ...actions }: Actions & { products: Product[]; stores: Shop[]; shop?: Shop }) {
  const initial = useSearchParams();
  const [params, setParams] = useState(() => new URLSearchParams(initial));
  const search = useRef<HTMLInputElement>(null);
  const query = params.get("q") ?? "";
  const storeId = shop?.id ?? params.get("tienda") ?? "";
  const category = params.get("categoria") ?? "";
  const order = params.get("orden") ?? "";
  const focus = initial.has("buscar");
  useEffect(() => { if (focus) search.current?.focus({ preventScroll: true }); }, [focus]);

  function update(changes: Record<string, string>) {
    const url = new URL(window.location.href);
    url.searchParams.delete("buscar");
    for (const [key, value] of Object.entries(changes)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    setParams(url.searchParams);
    window.history.replaceState(null, "", url);
  }

  const source = products.filter(p => !storeId || p.storeId === storeId);
  const categories = Array.from(new Set(source.map(p => p.category).filter(c => c !== null))).sort();
  const term = normalize(query);
  const items = source.filter(p => (!category || p.category === category) &&
    normalize([p.name, p.sku, p.color, p.shop.name, p.shop.category, p.category].join(" ")).includes(term));
  if (!order && !storeId) {
    const positions = new Map<string, number>();
    const rank = new Map(items.map(p => {
      const index = positions.get(p.storeId) ?? 0;
      positions.set(p.storeId, index + 1);
      return [p.sku, index];
    }));
    items.sort((a, b) => rank.get(a.sku)! - rank.get(b.sku)!);
  }
  if (order === "menor") items.sort((a,b) => a.price - b.price);
  if (order === "mayor") items.sort((a,b) => b.price - a.price);
  if (order === "nombre") items.sort((a,b) => a.name.localeCompare(b.name, "es"));
  const reset = () => update({ q: "", categoria: "", tienda: "", orden: "" });

  return <div className="commerce" style={shop && workshopColors(shop)}>
    {shop ? <StoreCover shop={shop} stores={stores} /> : <><Trail>Catálogo</Trail><h1>Catálogo</h1></>}
    <section className="collection" aria-label="Productos">
      <div className="collection-tools">
        <label className="find-piece"><Search /><input type="search" placeholder={shop ? "Buscar" : "Buscar productos o tiendas"}
          aria-label="Buscar productos" value={query} ref={search} onChange={e => update({ q: e.target.value })} /></label>
        {!shop && <>
          <select aria-label="Filtrar por tienda" value={storeId} onChange={e => update({ tienda: e.target.value, categoria: "" })}>
            <option value="">Tiendas</option>
            {stores.map(s => <option value={s.id} key={s.id}>{s.name}</option>)}
          </select>
          <select aria-label="Filtrar por categoría" value={category} onChange={e => update({ categoria: e.target.value })}>
            <option value="">Categorías</option>
            {categories.map(c => <option key={c}>{c}</option>)}
          </select>
        </>}
        {shop && <div className="categories" role="group" aria-label="Categorías">
          {["", ...categories].map(c => <button key={c} aria-pressed={category === c}
            onClick={() => update({ categoria: c })}>{c || "Todo"}</button>)}
        </div>}
        <select className="sort" value={order} aria-label="Ordenar por" onChange={e => update({ orden: e.target.value })}>
          <option value="">Ordenar</option>
          <option value="menor">Menor precio</option>
          <option value="mayor">Mayor precio</option>
          <option value="nombre">Nombre</option>
        </select>
      </div>
      <div className="results">
        <small role="status">{items.length === 1 ? "1 producto" : items.length + " productos"}</small>
        {(category || query || (!shop && storeId)) && <button className="text-link" onClick={reset}>Limpiar filtros</button>}
      </div>
      {items.length ? <ProductGrid items={items} inStore={!!shop} {...actions} /> :
        <div className="no-matches"><h2>No encontramos productos</h2>
          <button className="text-link" onClick={reset}>Ver todo <ArrowRight /></button></div>}
    </section>
    {shop?.text && <section id="historia" className="store-story">
      {shop.image && <Image src={storyImages[shop.image] ?? shop.image} width={500} height={320} alt="" unoptimized />}
      <div><h2>{shop.story ?? shop.name}</h2><p>{shop.text}</p>
        <Link href="/tiendas" className="text-link">Ver otras tiendas <ArrowRight /></Link>
      </div>
    </section>}
  </div>;
}

export function ProductPage({ item, products, lines, onAdd, ...actions }: Actions & {
  item: Product; products: Product[]; lines: CartLine[]; onAdd: (lines: CartLine[]) => void;
}) {
  const related = products.filter(p => p.storeId === item.storeId && p.sku !== item.sku)
    .sort((a,b) => Number(b.category === item.category) - Number(a.category === item.category)).slice(0,4);
  return <div className="commerce" style={workshopColors(item.shop)}>
    <Trail><Link href="/tiendas" back>Tiendas</Link><ChevronRight /><Link href={"/tiendas/" + item.storeId} back photoSku={item.sku}>{item.shop.name}</Link>
      <ChevronRight /><span>{item.name}</span></Trail>
    <ProductDetail full item={item} lines={lines} onAdd={onAdd} saved={actions.favorites.includes(item.sku)}
      onSave={() => actions.toggleFavorite(item.sku)} />
    {!!related.length && <section className="related">
      <div className="section-heading"><h2>Más de {item.shop.name}</h2><Link className="text-link" href={"/tiendas/" + item.storeId}>Ver todo <ArrowRight /></Link></div>
      <ProductGrid items={related} inStore {...actions} />
    </section>}
  </div>;
}

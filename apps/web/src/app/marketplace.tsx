"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowRight, ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, Heart, Info,
  MapPin, Menu, Search, ShoppingBag, Store, HandHeart, Truck, Scissors, X, House,
} from "lucide-react";
import { money, stockLeft, type CartLine, type Product, type Shop } from "../data/market";
import { Catalog, ProductDetail, Basket, ShopDetail } from "./shopping";

type Panel = { kind: "shop"; shop: Shop } | { kind: "product"; product: Product }
  | { kind: "catalog" | "favorites" | "basket" | "directory" | "about" | "menu" | "help" };

const sections = [["inicio", "Inicio"], ["tiendas", "Nuestras tiendas"], ["catalogo", "Catálogo"], ["historias", "Historias"]];

function Brand() {
  return <a className="brand" href="#inicio" aria-label="Centro Comercial Raíces, inicio">
    <span className="seal">R</span>
    <span>raíces.<small>Centro comercial digital</small></span>
  </a>;
}

function Rail({ children, label }: { children: React.ReactNode; label: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState("start");
  useEffect(() => {
    const row = track.current!;
    function update() {
      if (row.scrollWidth - row.clientWidth < 2) setEdge("both");
      else setEdge(row.scrollLeft < 2 ? "start" : row.scrollWidth - row.clientWidth - row.scrollLeft < 2 ? "end" : "");
    }
    const observer = new ResizeObserver(update);
    observer.observe(row);
    row.addEventListener("scroll", update);
    return () => {
      observer.disconnect();
      row.removeEventListener("scroll", update);
    };
  }, []);
  function advance(direction: number) {
    const row = track.current!;
    const distance = row.children[1].getBoundingClientRect().left - row.children[0].getBoundingClientRect().left;
    row.scrollBy({ left: distance * direction });
  }
  return <div className="rail">
    <div ref={track} className="track" role="group" aria-label={label} tabIndex={0}>{children}</div>
    <button className="circle prev" disabled={edge === "start" || edge === "both"} onClick={() => advance(-1)} aria-label={"Ver anteriores en " + label}><ChevronLeft /></button>
    <button className="circle next" disabled={edge === "end" || edge === "both"} onClick={() => advance(1)} aria-label={"Ver siguientes en " + label}><ChevronRight /></button>
  </div>;
}

const storageKey = "raices:vitrina-demo:v1";

export function Marketplace({ stores, products, available }: { stores: Shop[]; products: Product[]; available: boolean }) {
  const [stack, setStack] = useState<(Panel & { scrollTop?: number; trigger?: number })[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [restored, setRestored] = useState(false);
  const [active, setActive] = useState("inicio");
  const modal = useRef<HTMLDialogElement>(null);
  const panel = stack.at(-1);
  const open = (next: Panel) => {
    const dialog = modal.current;
    if (!panel || !dialog) return setStack([next]);
    const trigger = Array.from(dialog.querySelectorAll("button")).findIndex((button) => button === document.activeElement);
    const previous = { ...panel, scrollTop: dialog.scrollTop, trigger };
    setStack([...stack.slice(0, -1), previous, next]);
  };
  const showShop = (shop: Shop) => open({ kind: "shop", shop });
  const showProduct = (product: Product) => open({ kind: "product", product });
  const goCatalog = () => setStack([{ kind: "catalog" }]);
  const close = () => modal.current?.close();
  const toggleFavorite = (sku: string) => setFavorites((saved) =>
    saved.includes(sku) ? saved.filter((id) => id !== sku) : [...saved, sku]);
  const quantity = lines.reduce((sum, line) => sum + line.count, 0);

  useEffect(() => {
    if (!available) return;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
      if (Array.isArray(saved?.favorites)) setFavorites(saved.favorites.filter((sku: string) => products.some((item) => item.sku === sku)));
      if (Array.isArray(saved?.lines)) {
        const valid: CartLine[] = [];
        for (const line of saved.lines) {
          const item = products.find((product) => product.sku === line?.sku);
          if (!item || !item.variants.includes(line.variant) || !Number.isInteger(line.count) || line.count <= 0) continue;
          const count = Math.min(line.count, stockLeft(item, valid));
          if (count <= 0) continue;
          const existing = valid.find((entry) => entry.sku === line.sku && entry.variant === line.variant);
          if (existing) existing.count += count;
          else valid.push({ sku: item.sku, variant: line.variant, count });
        }
        setLines(valid);
      }
    } catch { /* Storage may be disabled by the browser. */ }
    setRestored(true);
  }, [available, products]);
  useEffect(() => {
    if (!available || !restored) return;
    try { localStorage.setItem(storageKey, JSON.stringify({ favorites, lines })); }
    catch { /* The current visit still works in memory. */ }
  }, [available, restored, favorites, lines]);

  useEffect(() => {
    const elements = sections.map(([id]) => document.getElementById(id)!);
    function updateSection() {
      const current = elements.filter((element) => element.getBoundingClientRect().top < window.innerHeight * 0.35);
      setActive(current.at(-1)?.id ?? "inicio");
    }
    updateSection();
    window.addEventListener("scroll", updateSection);
    return () => window.removeEventListener("scroll", updateSection);
  }, []);

  useLayoutEffect(() => {
    const dialog = modal.current!;
    if (!panel) return;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = panel.scrollTop ?? 0;
    const previous = panel.trigger == null ? undefined : dialog.querySelectorAll("button")[panel.trigger];
    const search = panel.kind === "catalog" ? dialog.querySelector<HTMLElement>('input[type="search"]') : null;
    const target = previous ?? search ?? dialog.querySelector<HTMLElement>("#panel-title");
    target?.focus({ preventScroll: true });
  }, [panel]);

  const navLinks = <>
    {sections.map(([id, label]) => id === "catalogo"
      ? <button key={id} onClick={goCatalog} aria-current={active === id ? "location" : undefined}>{label}</button>
      : <a key={id} href={"#" + id} onClick={close}
          aria-current={active === id ? "location" : undefined}>{label}</a>)}
    <button onClick={() => open({ kind: "about" })}>Conoce Raíces</button>
  </>;
  const bag = <span className="bag"><ShoppingBag /><span>{quantity}</span></span>;
  const featured = stores.flatMap((shop) => products.find((item) => item.storeId === shop.id && item.image) ?? []);
  const stories = [
    { photo: "cuero", slug: "ruben" }, { photo: "bordado", slug: "juan" }, { photo: "tejido", slug: "laura" },
  ].flatMap(({ photo, slug }) => {
    const shop = stores.find((item) => item.id === slug && item.story);
    return shop ? [{ photo, shop }] : [];
  });
  const status = available ? "Aún no hay tiendas publicadas." : "El catálogo está temporalmente fuera de servicio.";

  return <>
    <header className="topbar">
      <div className="top-inner">
        <Brand />
        <nav className="desktop-nav" aria-label="Principal">{navLinks}</nav>
        <div className="utilities">
          <button onClick={goCatalog} aria-label="Buscar productos"><Search /></button>
          <button className="desktop-action" onClick={() => open({ kind: "favorites" })} aria-label="Favoritos">
            <Heart fill={favorites.length ? "currentColor" : "none"} />
          </button>
          <button className="desktop-action" onClick={() => open({ kind: "basket" })} aria-label={"Carrito, " + quantity + " artículos"}>{bag}</button>
          <button className="mobile-action" onClick={() => open({ kind: "menu" })} aria-label="Abrir menú"><Menu /></button>
        </div>
      </div>
    </header>
    <main>
      <section className="hero" id="inicio">
        <Image className="hero-img" src="/imagenes/entrada.webp" alt="" fill sizes="100vw" preload unoptimized />
        <div className="hero-copy">
          <h1><span className="title-line">Centro Comercial</span><span className="hero-name">Raíces</span></h1>
          <p className="motto">De Cartago hacia afuera</p>
          <div className="hero-actions">
            <button className="btn primary" onClick={() => stores.length ? showShop(stores[0]) : open({ kind: "directory" })}>Vivamos la experiencia <ArrowRight /></button>
            <a className="btn secondary" href="#tiendas"><Store /> Explorar tiendas</a>
          </div>
        </div>
        <div className="hero-meta">
          <span><MapPin />Cartago, Valle del Cauca</span>
          <a href="#tiendas" aria-label="Bajar a nuestras tiendas"><ChevronDown /></a>
          <button onClick={() => open({ kind: "about" })}><Info /> Sitio de demostración</button>
        </div>
      </section>

      <section id="tiendas" className="showcase">
        <div className="section-heading">
          <h2>Nuestras tiendas</h2>
          <button className="text-link" onClick={() => open({ kind: "directory" })}>Ver directorio <ArrowUpRight /></button>
        </div>
        {!stores.length ? <p className="catalog-status">{status} {!available && <a href="/">Volver a intentar</a>}</p> : <Rail label="Nuestras tiendas">
          {stores.map((shop) => <button key={shop.id} className="facade" onClick={() => showShop(shop)}>
            {shop.image && <Image src={shop.image} alt="" fill sizes="(max-width: 680px) 80vw, 340px" unoptimized />}
            <span className="local">Local {shop.unit}</span>
            <span className="shop-title">{shop.name}<small>{shop.category}</small></span>
            <ArrowUpRight />
          </button>)}
        </Rail>}
      </section>

      <div className="benefits">
        <span><HandHeart />Compra directa al fabricante</span>
        <span><Scissors />Personalización por encargo</span>
        <span><Truck />Despacho por tienda</span>
      </div>

      <section id="catalogo" className="showcase">
        <div className="section-heading">
          <h2>Productos destacados</h2>
          <button className="text-link" onClick={goCatalog}>Ver catálogo <ArrowUpRight /></button>
        </div>
        {!featured.length ? <p className="catalog-status">{available ? "Aún no hay productos destacados." : status}</p> : <Rail label="Productos destacados">
          {featured.map((item) => <article className="highlight" key={item.sku}>
            <button onClick={() => showProduct(item)}>
              <Image src={item.image!} width={440} height={440} alt="" unoptimized />
              <small>{item.shop.name}</small><h3>{item.name}</h3><p>{money(item.price)}</p>
            </button>
            <button className="circle save" onClick={() => toggleFavorite(item.sku)} aria-label={"Favorito, " + item.name}
              aria-pressed={favorites.includes(item.sku)}><Heart /></button>
          </article>)}
        </Rail>}
      </section>
      <section className="showcase" id="historias">
        <div className="section-heading"><h2>Historias de oficio</h2></div>
        {!stories.length && <p className="catalog-status">{available ? "Aún no hay historias publicadas." : status}</p>}
        <div className="stories">{stories.map(({ photo, shop }) => <button key={photo} onClick={() => showShop(shop)}>
          <Image src={"/imagenes/" + photo + ".webp"} alt="" width={440} height={360} unoptimized />
          <small>{shop.name}</small><h3>{shop.story} <ArrowUpRight /></h3>
        </button>)}</div>
      </section>
    </main>
    <footer>
      <Brand />
      <nav aria-label="Pie de página">
        <button onClick={() => open({ kind: "about" })}>Conoce Raíces</button>
        <button onClick={() => open({ kind: "directory" })}>Directorio</button>
        <button onClick={() => open({ kind: "help" })}>Atención al cliente</button>
      </nav>
      <p>Demostración · Imágenes conceptuales creadas con IA · Pagos reales deshabilitados</p>
    </footer>
    <nav className="mobile-nav" aria-label="Secciones">
      <a href="#inicio" aria-current={active === "inicio" ? "location" : undefined}><House />Inicio</a>
      <a href="#tiendas" aria-current={active === "tiendas" ? "location" : undefined}><Store />Tiendas</a>
      <button onClick={goCatalog}><Search />Explorar</button>
      <button onClick={() => open({kind: "favorites"})}><Heart />Favoritos</button>
      <button onClick={() => open({kind: "basket"})}>{bag}Carrito</button>
    </nav>

    <dialog ref={modal} aria-labelledby="panel-title" closedby="any" onClose={() => setStack([])} data-panel={panel?.kind}>
      <div className="panel-bar">
        {stack.length > 1 && <button onClick={() => setStack(stack.slice(0, -1))}><ChevronLeft /> Volver</button>}
        <button aria-label="Cerrar" className="circle" onClick={close}><X /></button>
      </div>
      {panel?.kind === "menu" && <><h2 id="panel-title" tabIndex={-1}>Menú</h2><nav className="menu-links">{navLinks}
        <button onClick={() => open({kind: "help"})}>Atención al cliente</button></nav></>}
      {panel?.kind === "directory" && <><h2 id="panel-title" tabIndex={-1}>Directorio de tiendas</h2>
        {!stores.length && <p>{status}</p>}
        <div className="directory">{stores.map((shop) => <button key={shop.id} onClick={() => showShop(shop)}>
          {shop.image && <Image src={shop.image} width={280} height={180} alt="" unoptimized />}
          <small>Local {shop.unit} · {shop.category}</small>
          <h3>{shop.name}</h3>
          <span>{shop.description}</span>
          <span className="text-link">Entrar a la tienda <ArrowRight /></span>
        </button>)}</div></>}
      {panel?.kind === "shop" && <ShopDetail shop={panel.shop} stores={stores} products={products} onProduct={showProduct}
        onChange={(shop) => setStack([...stack.slice(0, -1), { kind: "shop", shop }])} />}
      {panel?.kind === "product" && <ProductDetail key={panel.product.sku} item={panel.product}
        saved={favorites.includes(panel.product.sku)} onSave={() => toggleFavorite(panel.product.sku)} lines={lines}
        onAdd={(updated) => { setLines(updated); open({kind:"basket"}); }} />}
      {panel?.kind === "basket" && <Basket lines={lines} stores={stores} products={products} available={available} setLines={setLines} browse={goCatalog} />}
      {panel?.kind === "favorites" && <><h2 id="panel-title" tabIndex={-1}>Favoritos</h2>
        {favorites.length ? <div className="rows">{products.filter((item) => favorites.includes(item.sku)).map((item) =>
          <div className="row" key={item.sku}><button onClick={() => showProduct(item)}>{item.name}<small>{item.shop.name}</small></button>
            <button className="circle" aria-label={"Quitar " + item.name} onClick={() => toggleFavorite(item.sku)}><X /></button>
          </div>)}</div> : <p>{available ? "Guarda con el corazón las piezas que te gustaría volver a ver." : status}</p>}
          <button className="btn primary" onClick={goCatalog}>Explorar catálogo <ArrowRight /></button></>}
      {stack.some((entry) => entry.kind === "catalog") && <div hidden={panel?.kind !== "catalog"}>
        <Catalog stores={stores} products={products} available={available} onProduct={showProduct} active={panel?.kind === "catalog"} /></div>}
      {panel?.kind === "about" && <><h2 id="panel-title" tabIndex={-1}>Conoce Raíces</h2>
        <p>Desde Cartago, Valle del Cauca, reunimos a fabricantes, artesanos y creadores para que puedas conocer sus oficios y elegir directamente en sus tiendas.</p>
        <p>Estás en una demostración. Las imágenes y los relatos son ilustrativos. Los precios, los plazos y las existencias son de prueba. Los pagos reales están deshabilitados.</p>
        <button className="btn primary" onClick={() => open({kind: "directory"})}>Ver directorio <ArrowRight /></button></>}
      {panel?.kind === "help" && <><h2 id="panel-title" tabIndex={-1}>Atención al cliente</h2>
        <p>¿Cómo se agrupan los pedidos?</p><p>Cada tienda prepara y despacha sus productos por separado. El transporte se cotiza según el peso y el destino.</p>
        <p>¿Cómo funciona esta demostración?</p><p>Explora las fichas y guarda productos en tu navegador. Los pedidos, los pagos y el envío de solicitudes están deshabilitados.</p>
        <button className="btn primary" onClick={goCatalog}>Explorar catálogo</button></>}
    </dialog>
  </>;
}

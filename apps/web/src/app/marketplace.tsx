"use client";

import Image from "next/image";
import { ProductPhotoTransition, StoreLink as Link } from "./store-link";
import { useRouter } from "next/navigation";
import type { Destination } from "./storefront";
import { Collection, StoreDirectory, ProductPage } from "./collection";
import { useEffect, useLayoutEffect, useRef, useState, ViewTransition } from "react";
import {
  ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Heart,
  Menu, Search, ShoppingBag, Store, X, House,
} from "lucide-react";
import { money, stockLeft, type CartLine, type Product, type Shop } from "../data/market";
import { ProductDetail, Basket } from "./shopping";
import { Shipping } from "./shipping";
import { useStorefrontMotion, animatePanelChange } from "./storefront-motion";

type Panel = { kind: "product"; product: Product }
  | { kind: "shipping"; shop: Shop }
  | { kind: "favorites" | "basket" | "about" | "menu" | "help" };

const sections = [["inicio", "Inicio"], ["tiendas", "Nuestras tiendas"], ["catalogo", "Catálogo"], ["historias", "Historias"]];

function Brand() {
  return <Link className="brand" href="/#inicio" aria-label="Centro Comercial Raíces, inicio" back>
    <span className="seal" aria-hidden="true">R</span>
    <span>raíces.<small>Centro comercial digital</small></span>
  </Link>;
}

type RailProps = {
  children: React.ReactNode;
  label: string;
  action: string;
  href: string;
};

function Rail({ children, label, action, href }: RailProps) {
  const track = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState("both");
  useEffect(() => {
    const row = track.current!;
    function update() {
      if (row.scrollWidth - row.clientWidth < 2) setEdge("both");
      else setEdge(row.scrollLeft < 2 ? "start" : row.scrollWidth - row.clientWidth - row.scrollLeft < 2 ? "end" : "");
    }
    const observer = new ResizeObserver(update);
    observer.observe(row);
    if (row.firstElementChild) observer.observe(row.firstElementChild);
    row.addEventListener("scroll", update);
    return () => {
      observer.disconnect();
      row.removeEventListener("scroll", update);
    };
  }, []);
  function advance(direction: number) {
    const row = track.current!;
    if (row.children.length < 2) return;
    const distance = row.children[1].getBoundingClientRect().left - row.children[0].getBoundingClientRect().left;
    row.scrollBy({ left: distance * direction });
  }
  return <>
    <div className="section-heading">
      <h2>{label}</h2>
      <Link className="text-link" href={href}>{action}</Link>
      {edge !== "both" && <div className="rail-controls">
        <button className="circle" disabled={edge === "start"} onClick={() => advance(-1)} aria-label={"Ver anteriores en " + label}><ChevronLeft /></button>
        <button className="circle" disabled={edge === "end"} onClick={() => advance(1)} aria-label={"Ver siguientes en " + label}><ChevronRight /></button>
      </div>}
    </div>
    <div ref={track} className="track" role="group" aria-label={label} tabIndex={0}>{children}</div>
  </>;
}

const storageKey = "raices:vitrina-demo:v1";

export function Marketplace({ stores, products, available, page, shop, item }: {
  stores: Shop[]; products: Product[]; available: boolean; page: Destination["kind"]; shop?: Shop; item?: Product;
}) {
  const router = useRouter();
  const home = page === "home";
  const route = [page, shop?.id ?? item?.sku].join("/");
  const main = useStorefrontMotion(route);
  const direction = useRef<1 | -1>(1);
  const [stack, setStack] = useState<(Panel & { scrollTop?: number; trigger?: number })[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [restored, setRestored] = useState(false);
  const [active, setActive] = useState("inicio");
  const modal = useRef<HTMLDialogElement>(null);
  const panel = stack.at(-1);
  const open = (next: Panel) => {
    const dialog = modal.current;
    if (!panel || !dialog?.open) return setStack([next]);
    const trigger = Array.from(dialog.querySelectorAll("button")).findIndex((button) => button === document.activeElement);
    const previous = { ...panel, scrollTop: dialog.scrollTop, trigger };
    setStack([...stack.slice(0, -1), previous, next]);
  };
  const showProduct = (product: Product) => open({ kind: "product", product });
  const close = () => modal.current?.close();
  const clearClosedPanel = async () => {
    const dialog = modal.current;
    if (!dialog || dialog.open) return;
    // Keep the current content in the top layer until the native exit finishes.
    await Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished));
    if (!dialog.open) setStack([]);
  };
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
          else valid.push({ storeId: item.storeId, sku: item.sku, variant: line.variant, count });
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
    if (!home) return;
    const elements = sections.map(([id]) => document.getElementById(id)!);
    function updateSection() {
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      const current = elements.filter((element) => element.getBoundingClientRect().top < window.innerHeight * 0.35);
      setActive(atEnd ? "historias" : current.at(-1)?.id ?? "inicio");
    }
    updateSection();
    window.addEventListener("scroll", updateSection);
    window.addEventListener("resize", updateSection);
    return () => {
      window.removeEventListener("scroll", updateSection);
      window.removeEventListener("resize", updateSection);
    };
  }, [home]);

  useLayoutEffect(() => {
    const dialog = modal.current!;
    if (!panel) return;
    const isSwitching = dialog.open;
    if (!isSwitching) dialog.showModal();
    dialog.scrollTop = panel.scrollTop ?? 0;
    const previous = panel.trigger == null ? undefined : dialog.querySelectorAll("button")[panel.trigger];
    const target = previous ?? dialog.querySelector<HTMLElement>("#panel-title");
    target?.focus({ preventScroll: true });
    const animation = isSwitching && animatePanelChange(dialog, direction.current);
    direction.current = 1;
    return () => { if (animation) animation.cancel(); };
  }, [panel]);

  const current = home ? active : page === "catalog" ? "catalogo" : "tiendas";
  const routes: Record<string, string> = { inicio: "/#inicio", tiendas: "/tiendas", catalogo: "/catalogo", historias: "/#historias" };
  const navLinks = <>
    {sections.map(([id, label]) => <Link key={id} href={routes[id]} onNavigate={close}
      aria-current={current === id ? "location" : undefined}>{label}</Link>)}
    <button onClick={() => open({ kind: "about" })}>Conoce Raíces</button>
  </>;
  const actions = { favorites, toggleFavorite, preview: showProduct };
  const onAdd = (updated: CartLine[]) => { setLines(updated); open({ kind: "basket" }); };
  const bag = <span className="bag"><ShoppingBag />{quantity > 0 && <span key={quantity}>{quantity}</span>}</span>;
  const embroiderer = stores.find((shop) => shop.id === "juan");
  const featuredIds: Record<string, string> = { dana: "dana-10", rosa: "rosa-07", laura: "laura-02" };
  const featured = stores.flatMap(store => products.find(product =>
    product.sku === (featuredIds[store.id] ?? store.id + "-01") && product.image) ?? []);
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
          <Link href="/catalogo?buscar=1" aria-label="Buscar productos"><Search /></Link>
          <button className="desktop-action" onClick={() => open({ kind: "favorites" })} aria-label="Favoritos">
            <Heart fill={favorites.length ? "currentColor" : "none"} />
          </button>
          <button className="desktop-action" onClick={() => open({ kind: "basket" })} aria-label={"Carrito, " + quantity + " artículos"}>{bag}</button>
          <button className="mobile-action" onClick={() => open({ kind: "menu" })} aria-label="Abrir menú"><Menu /></button>
        </div>
      </div>
    </header>
    <ViewTransition key={route} default="none"
      enter={{ "store-forward": "page-forward", "store-back": "page-back", default: "none" }}
      exit={{ "store-forward": "page-forward", "store-back": "page-back", default: "none" }}>
    <main ref={main}>
      {home && <>
      <section className="hero" id="inicio">
        <div className="hero-scene">
          <Image className="hero-img" src="/imagenes/bastidor.webp" alt="Una mano borda una flor en tonos terracota sobre lino" fill sizes="100vw" preload unoptimized />
        </div>
        <div className="hero-copy">
          <h1><span>De Cartago</span> <em>hacia afuera</em></h1>
          <p>Bordados, tejidos y cuero de los talleres del Valle del Cauca.</p>
          <div className="hero-actions">
            <a className="btn" href="#tiendas">Explorar tiendas <ArrowRight /></a>
            <Link className="text-link" href="/catalogo">Ver catálogo</Link>
          </div>
        </div>
        {embroiderer && <Link className="hero-credit" href={"/tiendas/" + embroiderer.id}>
          {embroiderer.name} <ArrowUpRight />
        </Link>}
      </section>

      <section id="tiendas" className="showcase">
        <Rail label="Nuestras tiendas" action="Ver directorio" href="/tiendas">
          {!stores.length && <p className="catalog-status">{status} {!available && <a href="/">Volver a intentar</a>}</p>}
          {stores.map((shop) => <Link key={shop.id} className="facade" href={"/tiendas/" + shop.id}>
            <span className="shop-photo" style={{ backgroundColor: shop.themeColor }}>
              {shop.image && <Image src={shop.image} alt="" fill sizes="(max-width: 680px) 80vw, 340px" unoptimized />}
            </span>
            <span className="shop-title">{shop.name}</span>
            <small>{shop.category}</small>
          </Link>)}
        </Rail>
      </section>

      <section id="catalogo" className="showcase">
        <Rail label="Productos destacados" action="Ver catálogo" href="/catalogo">
          {!featured.length && <p className="catalog-status">{available ? "Aún no hay productos destacados." : status}</p>}
          {featured.map((item) => <article className="highlight" key={item.sku}>
            <Link href={"/productos/" + item.sku} photoSku={item.sku}>
              <ProductPhotoTransition sku={item.sku}>
                <span className="product-photo"><Image src={item.image!} width={440} height={440} alt="" unoptimized /></span>
              </ProductPhotoTransition>
              <small>{item.shop.name}</small><h3>{item.name}</h3><p>{money(item.price)}</p>
            </Link>
            <button className="circle save" onClick={() => toggleFavorite(item.sku)} aria-label={"Favorito, " + item.name}
              aria-pressed={favorites.includes(item.sku)}><Heart /></button>
          </article>)}
        </Rail>
      </section>
      <section className="showcase" id="historias">
        <div className="section-heading">
          <h2>Historias de oficio</h2>
          {stores.length > 0 && <Link className="text-link" href={"/tiendas/" + stores[0].id}>Vivamos la experiencia <ArrowRight /></Link>}
        </div>
        {!stories.length && <p className="catalog-status">{available ? "Aún no hay historias publicadas." : status}</p>}
        <div className="stories">{stories.map(({ photo, shop }) => <Link key={photo} href={"/tiendas/" + shop.id + "#historia"}>
          <span className="story-photo"><Image src={"/imagenes/" + photo + ".webp"} alt="" width={440} height={360} unoptimized /></span>
          <small>{shop.name}</small><h3>{shop.story}</h3>
        </Link>)}</div>
      </section>
      </>}
      {!home && !available && <section className="showcase"><h1>Catálogo temporalmente no disponible</h1>
        <button className="text-link" onClick={() => router.refresh()}>Volver a intentar</button></section>}
      {available && page === "directory" && <StoreDirectory stores={stores} />}
      {available && (page === "catalog" || shop) && <Collection key={shop?.id ?? "catalog"} shop={shop}
        stores={stores} products={products} {...actions} />}
      {item && <ProductPage key={item.sku} item={item} products={products} lines={lines} onAdd={onAdd} {...actions} />}
    </main>
    </ViewTransition>
    <footer>
      <Brand />
      <nav aria-label="Pie de página">
        <button onClick={() => open({ kind: "about" })}>Conoce Raíces</button>
        <Link href="/tiendas">Directorio</Link>
        <button onClick={() => open({ kind: "help" })}>Atención al cliente</button>
      </nav>
      <div className="footer-info">
        <span>Cartago, Valle del Cauca</span>
        <button onClick={() => open({ kind: "about" })}>Sitio de demostración</button>
      </div>
    </footer>
    <nav className="mobile-nav" aria-label="Secciones">
      <Link href="/#inicio" aria-current={current === "inicio" ? "location" : undefined}><House />Inicio</Link>
      <Link href="/tiendas" aria-current={current === "tiendas" ? "location" : undefined}><Store />Tiendas</Link>
      <Link href="/catalogo" aria-current={current === "catalogo" ? "page" : undefined}><Search />Explorar</Link>
      <button onClick={() => open({kind: "favorites"})}><Heart />Favoritos</button>
      <button onClick={() => open({kind: "basket"})}>{bag}Carrito</button>
    </nav>

    <dialog ref={modal} aria-labelledby="panel-title" closedby="any" onClose={clearClosedPanel} data-panel={panel?.kind}>
      <div className="panel-bar">
        {stack.length > 1 && <button onClick={() => {
          direction.current = -1;
          setStack(stack.slice(0, -1));
        }}><ChevronLeft /> Volver</button>}
        <button aria-label="Cerrar" className="circle" onClick={close}><X /></button>
      </div>
      <div className="panel-content">
      {panel?.kind === "menu" && <><h2 id="panel-title" tabIndex={-1}>Menú</h2><nav className="menu-links">{navLinks}
        <button onClick={() => open({kind: "help"})}>Atención al cliente</button></nav></>}
      {panel?.kind === "product" && <ProductDetail key={panel.product.sku} item={panel.product}
        saved={favorites.includes(panel.product.sku)} onSave={() => toggleFavorite(panel.product.sku)} lines={lines}
        onAdd={onAdd} onNavigate={close} />}
      {panel?.kind === "basket" && <Basket lines={lines} stores={stores} products={products} available={available} setLines={setLines}
        onNavigate={close} checkout={(shop) => open({ kind: "shipping", shop })} />}
      {panel?.kind === "shipping" && <Shipping shop={panel.shop} lines={lines} products={products} />}
      {panel?.kind === "favorites" && <><h2 id="panel-title" tabIndex={-1}>Favoritos</h2>
        {favorites.length ? <div className="rows">{products.filter((item) => favorites.includes(item.sku)).map((item) =>
          <div className="row" key={item.sku}><Link href={"/productos/" + item.sku} onNavigate={close}>{item.name}<small>{item.shop.name}</small></Link>
            <button className="circle" aria-label={"Quitar " + item.name} onClick={() => toggleFavorite(item.sku)}><X /></button>
          </div>)}</div> : <p>{available ? "Guarda con el corazón las piezas que te gustaría volver a ver." : status}</p>}
          <Link className="btn primary" href="/catalogo" onNavigate={close}>Explorar catálogo <ArrowRight /></Link></>}
      {panel?.kind === "about" && <><h2 id="panel-title" tabIndex={-1}>Conoce Raíces</h2>
        <p>Raíces reúne a fabricantes de Cartago. Cada tienda prepara y despacha sus propios pedidos.</p>
        <p>Esta demostración usa imágenes creadas con IA y relatos ilustrativos. Los precios, los plazos y las existencias son de prueba. Los pagos están deshabilitados.</p>
        <Link className="btn primary" href="/tiendas" onNavigate={close}>Ver directorio <ArrowRight /></Link></>}
      {panel?.kind === "help" && <><h2 id="panel-title" tabIndex={-1}>Atención al cliente</h2>
        <details className="explanation"><summary>¿Por qué hay un envío por tienda?</summary>
          <p>Cada tienda prepara y despacha sus productos por separado. Puedes cotizar un grupo y conservar el resto en el carrito.</p></details>
        <details className="explanation"><summary>¿Cómo consulto el costo del envío?</summary>
          <p>Elige una tienda en el carrito y selecciona el destino. En el resumen verás la tarifa de Raíces junto al subtotal de los productos.</p></details>
        <details className="explanation"><summary>¿Qué puedo hacer en la demostración?</summary>
          <p>Puedes guardar productos en este navegador y revisar el total con envío. Los pedidos y los pagos están deshabilitados.</p></details>
        <Link className="btn primary" href="/catalogo" onNavigate={close}>Explorar catálogo</Link></>}
      </div>
    </dialog>
  </>;
}

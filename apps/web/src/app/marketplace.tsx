"use client";

import { Home } from "./home";
import { StoreLink as Link } from "./store-link";
import { useRouter, useSearchParams } from "next/navigation";
import type { Destination } from "./storefront";
import { Collection, StoreDirectory, ProductPage } from "./collection";
import { useEffect, useLayoutEffect, useRef, useState, ViewTransition, type ReactNode } from "react";
import {
  ArrowRight, ArrowUp, ChevronLeft, Heart, MapPin,
  Menu, Search, ShoppingBag, Store, UserRound, X, House,
} from "lucide-react";
import { restoreCart, type CartLine, type Product, type Shop } from "../data/market";
import type { CustomerProfile } from "@ccraices/shared/customers";
import { ProductDetail, Basket } from "./shopping";
import type { OrderReceipt } from "@ccraices/shared/orders";
import { OrderConfirmation, Shipping } from "./shipping";
import { useStorefrontMotion, animatePanelChange } from "./storefront-motion";

type Panel = { kind: "product"; product: Product }
  | { kind: "shipping"; shop: Shop }
  | { kind: "order"; order: OrderReceipt; shopName: string }
  | { kind: "favorites" | "basket" | "about" | "menu" | "help" };

const sections = [["inicio", "Inicio"], ["tiendas", "Nuestras tiendas"], ["catalogo", "Catálogo"], ["historias", "Historias"]];

function Brand() {
  return <Link className="brand" href="/#inicio" aria-label="Centro Comercial Raíces, inicio" back>
    <span>Raíces<small>Centro comercial</small></span>
  </Link>;
}

const storageKey = "raices:vitrina-demo:v1";

export function Marketplace({ stores, products, available, page, shop, item, orderId, customer, children }: {
  stores: Shop[]; products: Product[]; available: boolean; page: Destination["kind"]; shop?: Shop; item?: Product;
  orderId?: string; customer?: CustomerProfile; children?: ReactNode;
}) {
  const router = useRouter();
  const openCart = useSearchParams().get("carrito") === "1";
  const home = page === "home";
  const route = [page, shop?.id ?? item?.sku ?? orderId].join("/");
  const main = useStorefrontMotion(route);
  const direction = useRef<1 | -1>(1);
  const [stack, setStack] = useState<(Panel & { scrollTop?: number; trigger?: number })[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [restored, setRestored] = useState(false);
  const [active, setActive] = useState("inicio");
  const [confirmingOrder, setConfirmingOrder] = useState(false);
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
      if (Array.isArray(saved?.lines)) setLines(restoreCart(saved.lines, products));
    } catch { /* Storage may be disabled by the browser. */ }
    setRestored(true);
  }, [available, products]);
  useEffect(() => {
    if (!available || !restored) return;
    try { localStorage.setItem(storageKey, JSON.stringify({ favorites, lines })); }
    catch { /* The current visit still works in memory. */ }
  }, [available, restored, favorites, lines]);

  useEffect(() => {
    if (page !== "catalog" || !openCart) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("carrito");
    window.history.replaceState(null, "", url);
    setStack([{ kind: "basket" }]);
  }, [page, openCart]);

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

  const current = home ? active : page === "catalog" ? "catalogo"
    : page === "account" || page === "orders" || page === "order" ? "cuenta" : "tiendas";
  const routes: Record<string, string> = { inicio: "/#inicio", tiendas: "/tiendas", catalogo: "/catalogo", historias: "/#historias" };
  const navLinks = <>
    {sections.map(([id, label]) => <Link key={id} href={routes[id]} onNavigate={close}
      aria-current={current === id ? "location" : undefined}>{label}</Link>)}
    <button onClick={() => open({ kind: "about" })}>Conoce Raíces</button>
  </>;
  const actions = { favorites, toggleFavorite, preview: showProduct };
  const onAdd = (updated: CartLine[]) => { setLines(updated); open({ kind: "basket" }); };
  const bag = <span className="bag"><ShoppingBag />{quantity > 0 && <span key={quantity}>{quantity}</span>}</span>;
  const status = available ? "Aún no hay tiendas publicadas." : "El catálogo está temporalmente fuera de servicio.";

  return <>
    <header className="topbar">
      <div className="top-inner">
        <Brand />
        <nav className="desktop-nav" aria-label="Principal">{navLinks}</nav>
        <div className="utilities">
          <Link href="/catalogo?buscar=1" aria-label="Buscar productos"><Search /></Link>
          <Link className="desktop-action" href="/mi-cuenta" aria-current={current === "cuenta" ? "page" : undefined}
            aria-label="Mi cuenta"><UserRound /></Link>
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
    <main id="arriba" ref={main}>
      {home && <Home stores={stores} products={products} available={available} status={status} {...actions} />}
      {!home && !children && !available && <section className="showcase"><h1>Catálogo temporalmente no disponible</h1>
        <button className="text-link" onClick={() => router.refresh()}>Volver a intentar</button></section>}
      {available && page === "directory" && <StoreDirectory stores={stores} />}
      {available && (page === "catalog" || shop) && <Collection key={shop?.id ?? "catalog"} shop={shop}
        stores={stores} products={products} {...actions} />}
      {item && <ProductPage key={item.sku} item={item} products={products} lines={lines} onAdd={onAdd} {...actions} />}
      {children}
    </main>
    </ViewTransition>
    <footer>
      <div className="footer-origin">
        <Brand />
        <span><MapPin aria-hidden="true" /> Cartago, Valle del Cauca</span>
      </div>
      <nav aria-label="Pie de página">
        <Link href="/tiendas">Directorio de tiendas</Link>
        <Link href="/catalogo">Catálogo completo</Link>
        <Link href="/mis-pedidos">Mis pedidos</Link>
        <button onClick={() => open({ kind: "about" })}>Conoce Raíces</button>
        <button onClick={() => open({ kind: "help" })}>Atención al cliente</button>
        <button onClick={() => open({ kind: "about" })}>Sitio de demostración</button>
      </nav>
      <a className="back-to-top" href="#arriba" aria-label="Volver arriba" title="Volver arriba"><ArrowUp /></a>
    </footer>
    <nav className="mobile-nav" aria-label="Secciones">
      <Link href="/#inicio" aria-current={current === "inicio" ? "location" : undefined}><House />Inicio</Link>
      <Link href="/tiendas" aria-current={current === "tiendas" ? "location" : undefined}><Store />Tiendas</Link>
      <Link href="/catalogo" aria-current={current === "catalogo" ? "page" : undefined}><Search />Explorar</Link>
      <button onClick={() => open({kind: "favorites"})}><Heart />Favoritos</button>
      <button onClick={() => open({kind: "basket"})}>{bag}Carrito</button>
    </nav>

    <dialog ref={modal} aria-labelledby="panel-title" closedby={confirmingOrder ? "none" : "any"}
      onCancel={(event) => { if (confirmingOrder) event.preventDefault(); }}
      onClose={clearClosedPanel} data-panel={panel?.kind}>
      <div className="panel-bar">
        {stack.length > 1 && <button disabled={confirmingOrder} onClick={() => {
          direction.current = -1;
          setStack(stack.slice(0, -1));
        }}><ChevronLeft /> Volver</button>}
        <button aria-label="Cerrar" className="circle" disabled={confirmingOrder} onClick={close}><X /></button>
      </div>
      <div className="panel-content">
      {panel?.kind === "menu" && <><h2 id="panel-title" tabIndex={-1}>Menú</h2><nav className="menu-links">{navLinks}
        <Link href="/mi-cuenta" onNavigate={close}>Mi cuenta</Link>
        <Link href="/mis-pedidos" onNavigate={close}>Mis pedidos</Link>
        <button onClick={() => open({kind: "help"})}>Atención al cliente</button></nav></>}
      {panel?.kind === "product" && <ProductDetail key={panel.product.sku} item={panel.product}
        saved={favorites.includes(panel.product.sku)} onSave={() => toggleFavorite(panel.product.sku)} lines={lines}
        onAdd={onAdd} onNavigate={close} />}
      {panel?.kind === "basket" && <Basket lines={lines} stores={stores} products={products} available={available} setLines={setLines}
        customer={customer} onNavigate={close} checkout={(shop) => open({ kind: "shipping", shop })} />}
      {panel?.kind === "shipping" && <Shipping shop={panel.shop} lines={lines} products={products} signedIn={!!customer}
        onConfirming={setConfirmingOrder} onConfirmed={(order, quote) => {
          setLines(current => current.map(line => {
            if (line.storeId !== order.storeId) return line;
            const confirmed = quote.lines.find(item => item.sku === line.sku && item.variant === line.variant);
            return confirmed ? { ...line, count: line.count - confirmed.count } : line;
          }).filter(line => line.count > 0));
          setStack(current => [...current.slice(0, -1), { kind: "order", order, shopName: panel.shop.name }]);
          router.refresh();
        }} />}
      {panel?.kind === "order" && <OrderConfirmation order={panel.order} shopName={panel.shopName} onClose={close} />}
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
          <p>Puedes guardar productos, revisar el total con envío y confirmar un pedido de prueba. La demostración no realiza cobros ni despachos.</p></details>
        <Link className="btn primary" href="/catalogo" onNavigate={close}>Explorar catálogo</Link></>}
      </div>
    </dialog>
  </>;
}

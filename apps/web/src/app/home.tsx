import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, MapPin, Store, Truck, Heart } from "lucide-react";
import type { Product, Shop } from "../data/market";
import { ProductCards, type Actions } from "./collection";
import { StoreLink as Link } from "./store-link";

type RailProps = {
  children: React.ReactNode;
  label: string;
  shortLabel?: string;
  action: string;
  href: string;
};

function Rail({ children, label, shortLabel, action, href }: RailProps) {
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
      <h2>{shortLabel ? <><span className="long-label">{label}</span><span className="short-label">{shortLabel}</span></> : label}</h2>
      <Link className="text-link" href={href}>{action} <ArrowRight /></Link>
      {edge !== "both" && <div className="rail-controls">
        <button className="circle" disabled={edge === "start"} onClick={() => advance(-1)} aria-label={"Ver anteriores en " + label}><ChevronLeft /></button>
        <button className="circle" disabled={edge === "end"} onClick={() => advance(1)} aria-label={"Ver siguientes en " + label}><ChevronRight /></button>
      </div>}
    </div>
    <div ref={track} className="track" role="group" aria-label={label} tabIndex={edge === "both" ? undefined : 0}>{children}</div>
  </>;
}

const workshops = [
  { slug: "juan", photo: "bastidor", title: "Bordados", detail: "Flores bordadas a mano" },
  { slug: "ruben", photo: "cuero", title: "Cuero", detail: "Bolsos, cinturones y accesorios" },
  { slug: "laura", photo: "tejido", title: "Tejidos", detail: "Regalos en crochet" },
];

const entrance = {
  photo: "entrada", title: "Raíces", detail: "De Cartago hacia afuera", shop: undefined,
};

function Entrance({ stores }: { stores: Shop[] }) {
  const slides = [entrance, ...workshops.flatMap(workshop => {
    const shop = stores.find(s => s.id === workshop.slug);
    return shop ? [{ ...workshop, shop }] : [];
  })];
  const [photo, setPhoto] = useState(entrance.photo);
  const current = Math.max(0, slides.findIndex(slide => slide.photo === photo));
  const slide = slides[current];
  const touch = useRef<{ x: number; y: number } | null>(null);

  function step(direction: number) {
    setPhoto(slides[(current + direction + slides.length) % slides.length].photo);
  }

  return <section className="entrance" id="inicio" aria-label="Vivamos la experiencia" aria-roledescription="carrusel"
    onTouchStart={event => {
      const first = event.touches[0];
      touch.current = event.touches.length === 1 ? { x: first.clientX, y: first.clientY } : null;
    }}
    onTouchEnd={event => {
      if (!touch.current) return;
      const end = event.changedTouches[0];
      const dx = end.clientX - touch.current.x;
      const dy = end.clientY - touch.current.y;
      touch.current = null;
      if (Math.abs(dx) > Math.max(48, Math.abs(dy) * 1.5)) step(dx < 0 ? 1 : -1);
    }}>
    <div className="passage">
      {slides.map(({ photo }, index) => <Image key={photo} src={"/imagenes/" + photo + ".webp"}
        alt="" fill unoptimized preload={index === 0} fetchPriority={index === 0 ? "high" : "low"}
        className={index === current ? "in-view" : undefined} />)}
    </div>
    <div aria-live="polite" aria-atomic="true">
      <div className="entrance-copy" data-entrance={!slide.shop || undefined} key={slide.photo}>
        <div>
          <h1>
            <span>{slide.shop?.name ?? "Centro Comercial"}</span>
            {slide.title}
          </h1>
        </div>
        <p>{slide.detail}</p>
        {slide.shop ? <Link className="btn" href={"/tiendas/" + slide.shop.id}>Visitar tienda <ArrowRight /></Link>
          : <a className="btn" href="#tiendas">Explorar tiendas <ArrowDown /></a>}
      </div>
    </div>
    <span className="location"><MapPin /> Cartago, Valle del Cauca</span>
    {slides.length > 1 && <>
      <button className="passage-prev" aria-label="Vista anterior" onClick={() => step(-1)}><ChevronLeft /></button>
      <button className="passage-next" aria-label="Vista siguiente" onClick={() => step(1)}><ChevronRight /></button>
      <div className="passage-steps" role="group" aria-label="Elegir vista">
        {slides.map((item, index) => <button key={item.photo}
          aria-label={item.shop?.name ?? "Entrada a Raíces"} aria-current={index === current || undefined}
          onClick={() => setPhoto(item.photo)} />)}
      </div>
    </>}
  </section>;
}

const featuredIds: Record<string, string> = { dana: "dana-10", rosa: "rosa-07", laura: "laura-02" };

export function Home({ stores, products, available, status, ...actions }: Actions & {
  stores: Shop[]; products: Product[]; available: boolean; status: string;
}) {
  const featured = stores.flatMap(store => {
    const items = products.filter(product => product.storeId === store.id && product.image);
    const sku = featuredIds[store.id] ?? store.id + "-01";
    return items.find(product => product.sku === sku && product.stock)
      ?? items.find(product => product.stock) ?? items[0] ?? [];
  });
  const stories = workshops.flatMap(({ slug, photo }) => {
    const shop = stores.find(s => s.id === slug && s.story && s.text);
    return shop ? [{ photo: slug === "juan" ? "bordado" : photo, shop }] : [];
  });

  return <div className="home">
    <Entrance stores={stores} />
    <section id="tiendas" className="showcase">
      <Rail label="Nuestras tiendas" action="Ver directorio" href="/tiendas">
        {!stores.length && <p className="catalog-status">{status} {!available && <a href="/">Volver a intentar</a>}</p>}
        {stores.map(shop => <Link key={shop.id} className="facade" href={"/tiendas/" + shop.id}>
          <span className="shop-photo" style={{ backgroundColor: shop.themeColor }}>
            {shop.image && <Image src={shop.image} alt="" fill unoptimized />}
            <span>Local {shop.unit} <ArrowUpRight /></span>
          </span>
          <span className="shop-title">{shop.name}</span>
          <small>{shop.category}</small>
        </Link>)}
      </Rail>
    </section>
    <section id="catalogo" className="showcase">
      <Rail label="Productos destacados" shortLabel="Destacados" action="Ver catálogo" href="/catalogo">
        {!featured.length && <p className="catalog-status">{available ? "Aún no hay productos destacados." : status}</p>}
        <ProductCards items={featured} {...actions} />
      </Rail>
    </section>
    <section className="showcase" id="historias">
      <div className="section-heading"><h2>Historias de oficio</h2></div>
      {!stories.length && <p className="catalog-status">{available ? "Aún no hay historias publicadas." : status}</p>}
      <div className="stories">{stories.map(({ photo, shop }) => <Link key={photo} href={"/tiendas/" + shop.id + "#historia"}>
        <Image src={"/imagenes/" + photo + ".webp"} alt="" fill unoptimized />
        <small>{shop.name}</small><h3>{shop.story} <ArrowUpRight /></h3>
      </Link>)}</div>
    </section>
    <nav className="benefits" aria-label="Comprar en Raíces">
      <Link href="/tiendas"><Store /> Compra directa al fabricante</Link>
      <Link href="/catalogo?carrito=1"><Truck /> Cotiza el envío en tu carrito</Link>
      <Link href="/mi-cuenta"><Heart /> Guarda tu carrito en tu cuenta</Link>
    </nav>
  </div>;
}

"use client";

import type { ProductSummary } from "@ccraices/shared/catalog";
import Image from "next/image";
import { productThumbnail } from "../../media/product-thumbnail";
import { useState } from "react";
import { ChevronRight, Package, Search, SlidersHorizontal } from "lucide-react";
import { money } from "../../../data/market";
import { StoreLink as Link, ProductPhotoTransition } from "../../store-link";
import styles from "./catalog.module.css";

const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function ProductList({ products, initialSearch, initialStock }: {
  products: Pick<ProductSummary, "sku" | "name" | "category" | "stock" | "image" | "price">[]; initialSearch: string; initialStock: string;
}) {
  const [search, setSearch] = useState(initialSearch);
  const [stock, setStock] = useState(initialStock);
  const match = normalize(search.trim());
  const visible = products.filter(item => (stock !== "agotado" || !item.stock)
    && normalize([item.name, item.sku, item.category].join(" ")).includes(match));
  if (stock === "menor") visible.sort((a, b) => a.stock - b.stock);

  function update(buscar: string, filter: string) {
    setSearch(buscar);
    setStock(filter);
    const url = new URL(window.location.href);
    if (buscar) url.searchParams.set("buscar", buscar);
    else url.searchParams.delete("buscar");
    if (filter) url.searchParams.set("stock", filter);
    else url.searchParams.delete("stock");
    window.history.replaceState(null, "", url);
  }

  return <>
    <div className={styles.search}>
      <label><Search aria-hidden /><input type="search" aria-label="Buscar productos" placeholder="Nombre, categoría o SKU"
        maxLength={100} value={search} onChange={event => update(event.target.value, stock)} /></label>
      <label><SlidersHorizontal aria-hidden /><select aria-label="Inventario" value={stock} onChange={event => update(search, event.target.value)}>
        <option value="">Todos los productos</option>
        <option value="menor">Menor inventario</option>
        <option value="agotado">Agotados</option>
      </select></label>
      <span role="status">{visible.length} de {products.length}</span>
    </div>
    {!visible.length ? <div className={styles.empty}>
      <Package aria-hidden />
      <h2>{products.length ? "Sin resultados" : "Tu catálogo está vacío"}</h2>
      {products.length > 0 && <button className="text-link" onClick={() => update("", "")}>Limpiar filtros</button>}
    </div> : <div className={styles.products}>
      <div aria-hidden="true"><span>Producto</span><span>Precio</span><span>Disponibles</span></div>
      <ul>{visible.map(item => {
        const params = new URLSearchParams({ sku: item.sku });
        if (search) params.set("buscar", search);
        if (stock) params.set("stock", stock);
        return <li key={item.sku}>
          <Link href={"/proveedores/tienda/producto?" + params} className={styles.product} photoSku={item.image ? item.sku : undefined}>
            {item.image ? <ProductPhotoTransition sku={item.sku}>
              <Image width={64} height={64} src={productThumbnail(item.image)} alt="" unoptimized />
            </ProductPhotoTransition> : <Package aria-hidden />}
            <div><strong>{item.name}</strong><small>{item.sku}</small></div>
            <span>{money(item.price)}</span>
            <span data-empty={!item.stock}>{item.stock ? item.stock + (item.stock === 1 ? " unidad" : " unidades") : "Agotado"}</span>
            <ChevronRight aria-hidden />
          </Link>
        </li>;
      })}</ul>
    </div>}
  </>;
}

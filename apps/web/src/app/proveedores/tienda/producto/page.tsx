import type { CatalogProductBaseline, DirectCatalogProduct } from "@ccraices/shared/supplier-catalog";
import { notFound } from "next/navigation";
import Image from "next/image";
import { Archive, ArrowUpRight, Boxes, ChevronRight, FilePenLine, Package, Tag } from "lucide-react";
import { StoreLink as Link, ProductPhotoTransition } from "../../../store-link";
import { loadCatalog } from "../../../storefront";
import { money } from "../../../../data/market";
import { adminRequest, readCatalogAdminAccess } from "../../../administracion/catalogo/access";
import { EditCopyForm } from "../../../administracion/catalogo/forms";
import { Back, CatalogWorkspace, catalogPath, productPath, requestsPath } from "../catalog-ui";
import { ProductCategory } from "../category-picker";
import { catalogRequest, readStore } from "../catalog-data";
import styles from "../catalog.module.css";

export const metadata = { title: "Gestionar producto | Raíces" };
const actions = [
  ["SOL-02", "Modificar ficha y categoría", FilePenLine],
  ["SOL-03", "Cambiar precio", Tag],
  ["SOL-04", "Ajustar inventario", Boxes],
  ["SOL-13", "Retirar producto", Archive],
] as const;

export default async function ProductPage({ searchParams }: {
  searchParams: Promise<{ sku?: string; editar?: string; guardado?: string; buscar?: string; stock?: string }>;
}) {
  const { sku, editar, guardado, buscar, stock } = await searchParams;
  if (!sku || typeof sku !== "string") notFound();
  const [access, result, catalog] = await Promise.all([
    readStore(), catalogRequest<CatalogProductBaseline>("/products/" + encodeURIComponent(sku)), loadCatalog(),
  ]);
  const store = access.data?.storeSlug;
  const product = result.data;
  const image = catalog.products.find(item => item.sku === sku && item.storeId === store)?.image;
  const permissions = store ? await readCatalogAdminAccess(store) : undefined;
  const direct = permissions?.editCopy;
  const directDetails = permissions?.direct.includes("SOL-02");
  const categories = directDetails || access.data?.requests ? await catalogRequest<string[]>("/categories") : null;
  const groups = [
    { title: "Gestionar producto", items: actions.filter(([type]) => permissions?.direct.includes(type)) },
    { title: "Solicitar cambios", items: actions.filter(([type]) => access.data?.requests && !permissions?.direct.includes(type)) },
  ];
  const edit = direct && editar === "1" && store ? await adminRequest<DirectCatalogProduct>(
    "/stores/" + encodeURIComponent(store) + "/products/" + encodeURIComponent(sku),
  ) : null;
  const filters = new URLSearchParams();
  if (typeof buscar === "string" && buscar) filters.set("buscar", buscar);
  if (stock === "menor" || stock === "agotado") filters.set("stock", stock);
  const detailPath = productPath(sku) + (filters.size ? "&" + filters : "");
  return <CatalogWorkspace current="store" view={sku + (edit ? ":edit" : "")}>
    <Back href={edit ? detailPath : catalogPath + (filters.size ? "?" + filters : "")} photoSku={!edit && image ? sku : undefined}>{edit ? "Volver al producto" : "Productos"}</Back>
    {!product || !store ? <p role="alert">{result.error ?? access.error}</p> :
      <div className={styles.detail}>
        {image ? <ProductPhotoTransition sku={sku}>
          <div className={styles.picture}><Image alt={product.name} src={image} fill unoptimized /></div>
        </ProductPhotoTransition> : <div className={styles.picture}><Package aria-hidden /></div>}
        <section>
          <p className={styles.meta}>SKU {sku}</p>
          <h1>{product.name}</h1>
          {edit ? <>
            <p>El nombre y la descripción se publicarán al guardar.</p>
            {"error" in edit ? <p role="alert">{edit.error}</p> :
              <EditCopyForm product={edit.data} store={store} supplierView filters={filters.toString()} />}
          </> : <>
            {guardado === "1" && <p role="status" className={styles.saved}>Cambios guardados en la tienda.</p>}
            <dl className={styles.facts}>
              <div><dt>Precio</dt><dd>{money(Number(product.priceCop))}</dd></div>
              <div><dt>Disponibles</dt><dd>{product.availableStock}</dd></div>
              <div><dt>En inventario</dt><dd>{product.onHand}</dd></div>
            </dl>
            {categories?.data ? <ProductCategory key={product.versionId} product={product} options={categories.data}
              directStore={directDetails ? store : undefined} /> : <>
              <p>Categoría <strong>{product.category || "Sin categoría"}</strong></p>
              {categories?.error && <p role="alert">{categories.error}</p>}
            </>}
            {product.description && <p className={styles.description}>{product.description}</p>}
            <div className={styles.formActions}>
              {direct && !permissions?.direct.includes("SOL-02") && <Link href={detailPath + "&editar=1"} className="btn primary">Editar ficha</Link>}
              <Link href={"/productos/" + encodeURIComponent(sku)} className="text-link">Ver en tienda <ArrowUpRight aria-hidden /></Link>
            </div>
            {groups.map(group => group.items.length > 0 && <section key={group.title}>
              <h2>{group.title}</h2>
              {group.items.map(([type, label, Icon]) =>
              <Link className={styles.change} data-retire={type === "SOL-13"} key={type} href={(permissions?.direct.includes(type) ? catalogPath + "/gestionar?" : requestsPath + "/nueva?") + new URLSearchParams({ tipo: type, sku })}>
                <Icon aria-hidden />{type === "SOL-02" && direct ? permissions?.direct.includes(type) ? "Editar ficha y categoría" : "Cambiar categoría" : label}<ChevronRight aria-hidden />
              </Link>)}
            </section>)}
          </>}
        </section>
      </div>}
  </CatalogWorkspace>;
}

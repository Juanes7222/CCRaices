import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import type { CatalogProductBaseline } from "@ccraices/shared/supplier-catalog";
import { Back, CatalogWorkspace, catalogPath, productPath } from "../../catalog-ui";
import { catalogRequest, readStore } from "../../catalog-data";
import { isKind, kinds } from "../../request-fields";
import { readCatalogAdminAccess } from "../../../../administracion/catalogo/access";
import { ProductForm } from "../product-form";
import styles from "../../catalog.module.css";

export const metadata = { title: "Gestión de producto | Raíces" };

export default async function NewProposal({ searchParams }: { searchParams: Promise<{ tipo?: string; sku?: string; categoria?: string }> }) {
  const { tipo = "SOL-01", sku, categoria } = await searchParams;
  if (!isKind(tipo) || (tipo === "SOL-01" ? sku !== undefined : typeof sku !== "string" || !sku)) notFound();
  const original = sku ? await catalogRequest<CatalogProductBaseline>("/products/" + encodeURIComponent(sku)) : null;
  const access = await readStore();
  const store = access.data?.storeSlug;
  const directStore = store && (await readCatalogAdminAccess(store)).direct.includes(tipo) ? store : undefined;
  if (access.data && !directStore && !access.data.requests) return <CatalogWorkspace current="store">
    <Back href={catalogPath}>Productos</Back><p role="alert">Tu perfil no permite este cambio.</p>
  </CatalogWorkspace>;
  return <CatalogWorkspace current={directStore ? "store" : "requests"}>
    <Back href={sku ? productPath(sku) : catalogPath}>{sku ? "Volver al producto" : "Productos"}</Back>
    <h1>{directStore || tipo === "SOL-01" ? kinds[tipo] : "Solicitud de catálogo"}</h1>
    {!directStore && tipo !== "SOL-01" && <p>{kinds[tipo]}</p>}
    {access.error || original?.error ? <p role="alert">{access.error || original?.error}</p> : <>
      {original?.data && <p className={styles.meta}>{original.data.name} / {original.data.sku}</p>}
      <ProductForm selectedCategory={tipo === "SOL-02" ? categoria : undefined} context={{ id: randomUUID(), kind: tipo, sku, revision: 0, directStore, versionId: original?.data?.versionId, onHand: original?.data?.onHand }}
        previous={original?.data} />
    </>}
  </CatalogWorkspace>;
}

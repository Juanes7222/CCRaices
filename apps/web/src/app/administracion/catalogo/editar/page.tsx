import { notFound } from "next/navigation";
import type { DirectCatalogProduct } from "@ccraices/shared/supplier-catalog";
import { Back } from "../../../proveedores/tienda/catalog-ui";
import { adminRequest } from "../access";
import { EditCopyForm } from "../forms";
import styles from "../panel.module.css";

export const metadata = { title: "Editar ficha de producto | Raíces" };

export default async function EditProductPage({ searchParams }: {
  searchParams: Promise<{ tienda?: string; sku?: string; guardado?: string }>;
}) {
  const { tienda, sku, guardado } = await searchParams;
  if (typeof tienda !== "string" || typeof sku !== "string" || !tienda || !sku) notFound();
  const result = await adminRequest<DirectCatalogProduct>(
    "/stores/" + encodeURIComponent(tienda) + "/products/" + encodeURIComponent(sku),
  );
  if ("error" in result && result.status === 404) notFound();
  return <>
    <Back href="/proveedores/tienda">Productos</Back>
    <h1>Editar ficha del producto</h1>
    {"error" in result ? <p role="alert" className={styles.notice}>{result.error}</p> : <>
      <p className={styles.notice}>SKU {result.data.sku}. El nombre y la descripción se publican al guardar.</p>
      {guardado === "1" && <p role="status" className={styles.state}>Ficha guardada.</p>}
      <EditCopyForm key={result.data.versionId} store={tienda} product={result.data} />
    </>}
  </>;
}

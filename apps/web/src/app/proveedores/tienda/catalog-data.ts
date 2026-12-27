import "server-only";
import { cache } from "react";
import type { SupplierCatalogAccess } from "@ccraices/shared/supplier-catalog";
import { notFound, redirect } from "next/navigation";
import { accountRequest } from "../../account-api";

export async function catalogRequest<T>(path = "") {
  const result = await accountRequest<T>("/supplier/catalog" + path);
  if ("error" in result) {
    if (result.status === 401) redirect("/proveedores/registro?modo=ingreso");
    if (result.status === 403) redirect("/proveedores/registro");
    if (result.status === 404) notFound();
  }
  return "data" in result ? { data: result.data } : { error: result.error, status: result.status };
}

export const readStore = cache(() => catalogRequest<SupplierCatalogAccess>());

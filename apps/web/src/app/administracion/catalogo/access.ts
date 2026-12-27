import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { CatalogAdminAccess } from "@ccraices/shared/supplier-catalog";
import { accountRequest } from "../../account-api";

export { queuePath as catalogAdminPath } from "./queue-filters";

export const readCatalogAdminAccess = cache(async (slug?: string): Promise<CatalogAdminAccess> => {
  const query = slug ? "?store=" + encodeURIComponent(slug) : "";
  const result = await accountRequest<CatalogAdminAccess>("/catalog-admin/access" + query);
  return "data" in result ? result.data : { creator: false, inbox: false, editCopy: false, owner: false, direct: [] };
});

export async function adminRequest<T>(path: string, body?: unknown) {
  const result = await accountRequest<T>("/catalog-admin" + path, body === undefined ? undefined : { method: "POST", body });
  if ("error" in result && result.status === 401) redirect("/mi-cuenta?siguiente=administracion");
  return result;
}

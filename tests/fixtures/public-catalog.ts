import { expect, type APIRequestContext } from "@playwright/test";
import type { PublicCatalog } from "../../packages/shared/catalog";

export const api = "http://127.0.0.1:3001";

export async function readPublicCatalog(request: APIRequestContext): Promise<PublicCatalog> {
  const response = await request.get(api + "/catalog");
  await expect(response).toBeOK();
  return response.json();
}

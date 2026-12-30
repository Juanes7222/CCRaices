import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import type { CustomerProfile } from "@ccraices/shared/customers";

export const customerCookie = "raices_customer_session";

type ApiResult<T> = { data: T } | { status: number; error: string };
type RequestOptions = { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown };

export async function accountRequest<T>(
  path: string,
  options: RequestOptions & { anonymous?: true | "optional" } = {},
): Promise<ApiResult<T>> {
  const token = options.anonymous === true ? undefined : (await cookies()).get(customerCookie)?.value;
  if (!options.anonymous && !token) return { status: 401, error: "Inicia sesión para continuar." };
  return apiRequest<T>(path, options, token);
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}, token?: string): Promise<ApiResult<T>> {
  const headers = new Headers();
  if (token) headers.set("Authorization", "Bearer " + token);
  const body = options.body instanceof FormData ? options.body : JSON.stringify(options.body);
  if (typeof body === "string") headers.set("Content-Type", "application/json");

  try {
    const origin = process.env.CATALOG_API_URL ?? "http://127.0.0.1:3001";
    const response = await fetch(new URL(path, origin), {
      method: options.method ?? "GET",
      headers,
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(body instanceof FormData ? 16_000 : 10_000),
    });
    if (response.ok) return { data: response.status === 204 ? undefined as T : await response.json() as T };
    const failure = await response.json();
    return {
      status: response.status,
      error: response.status < 500 && typeof failure.message === "string" ? failure.message : "El servicio no está disponible. Inténtalo de nuevo.",
    };
  } catch {
    return { status: 503, error: "El servicio no está disponible. Inténtalo de nuevo." };
  }
}

export const readCustomer = cache(() => accountRequest<CustomerProfile>("/customers/me"));

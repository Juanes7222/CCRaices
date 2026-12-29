import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { InternalProfile } from "@ccraices/shared/internal-permissions";

export const secureCookie = process.env.NODE_ENV === "production";
export const sessionCookie = secureCookie ? "__Host-raices_internal" : "raices_internal";
export const privateHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

type Result<T> = { data: T } | { error: string; status: number };
type Options = { method?: "POST"; body?: unknown; public?: true };

export async function internalFetch(path: string, options: Options = {}): Promise<Response> {
  const token = options.public ? null : (await cookies()).get(sessionCookie)?.value;
  if (!options.public && !token) return new Response(null, { status: 401 });
  const headers = new Headers(token ? { Authorization: "Bearer " + token } : undefined);
  const multipart = options.body instanceof FormData;
  const body = multipart ? options.body as FormData : JSON.stringify(options.body);
  if (typeof body === "string") headers.set("Content-Type", "application/json");
  const origin = process.env.ADMIN_API_URL ?? "http://127.0.0.1:3001";
  return fetch(new URL("/internal" + path, origin), {
    method: options.method ?? "GET", headers, body, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(multipart ? 18_000 : 10_000),
  });
}

export async function internalRequest<T>(path: string, options?: Options): Promise<Result<T>> {
  try {
    const response = await internalFetch(path, options);
    if (response.ok) return { data: response.status === 204 ? undefined as T : await response.json() as T };
    const body = await response.json().catch(() => null);
    return {
      status: response.status,
      error: response.status < 500 && typeof body?.message === "string" ? body.message
        : response.status === 401 ? "Inicia sesión para entrar al panel." : "El panel no está disponible en este momento.",
    };
  } catch {
    return { error: "No pudimos conectar con el panel. Inténtalo de nuevo.", status: 503 };
  }
}

export const readTeamMember = cache(() => internalRequest<InternalProfile>("/me"));

export async function panelRequest<T>(path: string, body?: unknown) {
  const result = await internalRequest<T>(path, body === undefined ? undefined : { method: "POST", body });
  if ("error" in result && result.status === 401) redirect("/ingreso");
  return result;
}

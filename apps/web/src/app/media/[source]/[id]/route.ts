import { cookies } from "next/headers";
import { customerCookie } from "../../../account-api";
import { photoIdPattern } from "../../photo-path";

const sources = {
  tiendas: { path: "/catalog/store-photos/", private: false },
  perfil: { path: "/catalog-admin/store-profile/images/", private: true },
  productos: { path: "/catalog/product-photos/", private: false },
  borradores: { path: "/supplier/catalog/photos/", private: true },
  revision: { path: "/catalog-admin/photos/", private: true },
};

export async function GET(request: Request, { params }: { params: Promise<{ source: string; id: string }> }) {
  const { source, id } = await params;
  const missing = () => new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  if (!Object.hasOwn(sources, source) || !photoIdPattern.test(id)) return missing();
  const config = sources[source as keyof typeof sources];
  const headers = new Headers();
  if (config.private) {
    const token = (await cookies()).get(customerCookie)?.value;
    if (!token) return missing();
    headers.set("Authorization", "Bearer " + token);
  }
  try {
    const origin = process.env.CATALOG_API_URL ?? "http://127.0.0.1:3001";
    const url = new URL(config.path + id, origin);
    if (source === "productos" && new URL(request.url).searchParams.get("size") === "small") url.searchParams.set("size", "small");
    const photo = await fetch(url, { headers, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(4000) });
    if ([401, 403, 404].includes(photo.status)) return missing();
    if (!photo.ok || photo.headers.get("Content-Type") !== "image/webp") throw new Error("Foto no disponible.");
    return new Response(photo.body, {
      headers: {
        "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff",
        "Cache-Control": config.private ? "private, no-store" : "public, max-age=300",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}

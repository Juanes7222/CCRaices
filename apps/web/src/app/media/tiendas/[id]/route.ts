import { storePhotoId } from "../../../store-photo";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!storePhotoId("media/tiendas/" + id)) return new Response(null, { status: 404 });

  try {
    const origin = process.env.CATALOG_API_URL ?? "http://127.0.0.1:3001";
    const photo = await fetch(new URL("/catalog/store-photos/" + id, origin), {
      cache: "no-store", signal: AbortSignal.timeout(4000),
    });
    if (photo.status === 404) return new Response(null, { status: 404 });
    if (!photo.ok || photo.headers.get("Content-Type") !== "image/webp") throw new Error("Foto no disponible.");
    return new Response(photo.body, {
      headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}

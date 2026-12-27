import { cookies } from "next/headers";
import { staffCookie } from "../../../staff-api";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const noCache = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(_: Request, { params }: { params: Promise<{ id: string; attachmentId: string }> }) {
  const token = (await cookies()).get(staffCookie)?.value;
  if (!token) return new Response("Inicia sesión en la central de PQRS.", { status: 401, headers: noCache });
  const { id, attachmentId } = await params;
  if (!uuid.test(id) || !uuid.test(attachmentId)) {
    return new Response("Adjunto no encontrado.", { status: 404, headers: noCache });
  }

  const origin = process.env.CATALOG_API_URL ?? "http://127.0.0.1:3001";
  try {
    const response = await fetch(new URL("/support/inbox/" + id + "/attachments/" + attachmentId, origin), {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 401) return new Response("Tu sesión terminó. Vuelve a la central de PQRS.", { status: 401, headers: noCache });
    if (response.status === 404) return new Response("Adjunto no encontrado.", { status: 404, headers: noCache });
    const disposition = response.headers.get("Content-Disposition");
    if (response.ok && response.body && disposition?.startsWith("attachment;")) {
      return new Response(response.body, {
        headers: { ...noCache, "Content-Type": "application/octet-stream", "Content-Disposition": disposition },
      });
    }
  } catch {
    return new Response("El adjunto no está disponible. Inténtalo de nuevo.", { status: 503, headers: noCache });
  }
  return new Response("El adjunto no está disponible. Inténtalo de nuevo.", { status: 503, headers: noCache });
}

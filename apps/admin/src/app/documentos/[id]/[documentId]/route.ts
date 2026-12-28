import { internalFetch, privateHeaders } from "../../../api";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_: Request, { params }: { params: Promise<{ id: string; documentId: string }> }) {
  const { id, documentId } = await params;
  const fail = (text: string, status: number) => new Response(text, { status, headers: privateHeaders });
  if (!uuid.test(id) || !uuid.test(documentId)) return fail("Documento no encontrado.", 404);
  try {
    const response = await internalFetch("/applications/" + id + "/documents/" + documentId);
    if (response.status === 401) return fail("Inicia sesión en el panel para descargar el documento.", 401);
    if (response.status === 403 || response.status === 404) return fail("Documento no encontrado.", 404);
    const disposition = response.headers.get("Content-Disposition");
    if (response.ok && response.body && disposition?.startsWith("attachment;")) {
      return new Response(response.body, {
        headers: { ...privateHeaders, "Content-Type": "application/octet-stream", "Content-Disposition": disposition },
      });
    }
  } catch {
    return fail("El documento no está disponible. Inténtalo de nuevo.", 503);
  }
  return fail("El documento no está disponible. Inténtalo de nuevo.", 503);
}

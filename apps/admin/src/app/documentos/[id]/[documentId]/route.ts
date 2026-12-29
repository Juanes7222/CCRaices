import { privateDocumentResponse, privateFileHeaders } from "@ccraices/shared/private-files";
import { internalFetch } from "../../../api";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request, { params }: { params: Promise<{ id: string; documentId: string }> }) {
  const { id, documentId } = await params;
  const fail = (text: string, status: number) => new Response(text, { status, headers: privateFileHeaders });
  const unavailable = () => fail("El documento no está disponible. Inténtalo de nuevo.", 503);
  if (!uuid.test(id) || !uuid.test(documentId)) return fail("Documento no encontrado.", 404);
  try {
    const response = await internalFetch("/applications/" + id + "/documents/" + documentId);
    if (response.status === 401) return fail("Inicia sesión en el panel para abrir el documento.", 401);
    if (response.status === 403 || response.status === 404) return fail("Documento no encontrado.", 404);
    return await privateDocumentResponse(response, request, { allowSameOriginFrame: true }) ?? unavailable();
  } catch {
    return unavailable();
  }
}

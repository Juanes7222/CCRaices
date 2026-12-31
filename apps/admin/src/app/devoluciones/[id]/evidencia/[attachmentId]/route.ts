import { privateDocumentResponse, privateFileHeaders } from "@ccraices/shared/private-files";
import { internalFetch } from "../../../../api";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request, { params }: { params: Promise<{ id: string; attachmentId: string }> }) {
  const { id, attachmentId } = await params;
  const fail = (message: string, status: number) => new Response(message, { status, headers: privateFileHeaders });
  const missing = () => fail("Evidencia no encontrada.", 404);
  const unavailable = () => fail("La evidencia no está disponible. Inténtalo de nuevo.", 503);
  if (!uuid.test(id) || !uuid.test(attachmentId)) return missing();
  try {
    const upstream = await internalFetch(`/cases/pqrs/${id}/return-evidence/${attachmentId}`);
    if (upstream.status === 401) return fail("Inicia sesión en el panel para abrir la evidencia.", 401);
    if (upstream.status === 403 || upstream.status === 404) return missing();
    return await privateDocumentResponse(upstream, request, { allowSameOriginFrame: true }) ?? unavailable();
  } catch {
    return unavailable();
  }
}

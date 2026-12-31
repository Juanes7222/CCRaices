import { privateDocumentResponse, privateFileHeaders } from "@ccraices/shared/private-files";
import { internalFetch } from "../../../api";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const fail = (message: string, status: number) => new Response(message, { status, headers: privateFileHeaders });
  const missing = () => fail("Comprobante no encontrado.", 404);
  const unavailable = () => fail("El comprobante no está disponible. Inténtalo de nuevo.", 503);
  if (!uuid.test(id)) return missing();
  try {
    const response = await internalFetch(`/cases/pqrs/${id}/refund-receipt`);
    if (response.status === 401) return fail("Inicia sesión en el panel para abrir el comprobante.", 401);
    if (response.status === 403 || response.status === 404) return missing();
    return await privateDocumentResponse(response, request) ?? unavailable();
  } catch {
    return unavailable();
  }
}

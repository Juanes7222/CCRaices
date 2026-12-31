import { privateDocumentResponse, privateFileHeaders } from "@ccraices/shared/private-files";
import { cookies } from "next/headers";
import { staffCookie } from "../../../staff-api";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function GET(request: Request, { params }: { params: Promise<{ id: string; attachmentId: string }> }) {
  const fail = (message: string, status: number) => new Response(message, { status, headers: privateFileHeaders });
  const unavailable = () => fail("El adjunto no está disponible. Inténtalo de nuevo.", 503);
  const token = (await cookies()).get(staffCookie)?.value;
  if (!token) return fail("Inicia sesión en la central de PQRS.", 401);
  const { id, attachmentId } = await params;
  if (!uuid.test(id) || (attachmentId !== "reembolso" && !uuid.test(attachmentId))) {
    return fail("Adjunto no encontrado.", 404);
  }

  const origin = process.env.CATALOG_API_URL ?? "http://127.0.0.1:3001";
  try {
    const resource = attachmentId === "reembolso" ? "refund-receipt" : "attachments/" + attachmentId;
    const response = await fetch(new URL(`/support/inbox/${id}/${resource}`, origin), {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 401) return fail("Tu sesión terminó. Vuelve a la central de PQRS.", 401);
    if (response.status === 403 || response.status === 404) return fail("Adjunto no encontrado.", 404);
    return await privateDocumentResponse(response, request, { allowSameOriginFrame: true }) ?? unavailable();
  } catch {
    return unavailable();
  }
}

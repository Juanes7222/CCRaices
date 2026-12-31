import { privateDocumentResponse, privateFileHeaders } from "@ccraices/shared/private-files";
import { cookies } from "next/headers";
import { customerCookie } from "../../../../../account-api";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request, { params }: { params: Promise<{ id: string; kind: string }> }) {
  const { id, kind } = await params;
  const fail = (message: string, status: number) => new Response(message, { status, headers: privateFileHeaders });
  const unavailable = () => fail("El archivo no está disponible. Inténtalo de nuevo.", 503);
  if (!uuid.test(id) || !["carrier_receipt", "delivery_evidence"].includes(kind)) return fail("Archivo no encontrado.", 404);
  const token = (await cookies()).get(customerCookie)?.value;
  if (!token) return fail("Inicia sesión para abrir el archivo.", 401);
  const origin = process.env.CATALOG_API_URL ?? "http://127.0.0.1:3001";
  try {
    const response = await fetch(new URL(`/supplier/orders/${id}/shipment-records/${kind}`, origin), {
      headers: { Authorization: "Bearer " + token }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 401) return fail("Tu sesión terminó. Vuelve a iniciar sesión.", 401);
    if (response.status === 403 || response.status === 404) return fail("Archivo no encontrado.", 404);
    return await privateDocumentResponse(response, request) ?? unavailable();
  } catch {
    return unavailable();
  }
}

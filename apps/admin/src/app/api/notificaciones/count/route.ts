import type { InternalNotificationCount } from "@ccraices/shared/internal-notifications";
import { internalRequest, privateHeaders } from "../../../api";

export async function GET() {
  const result = await internalRequest<InternalNotificationCount>("/notifications/count");
  if ("error" in result) return new Response(null, { status: result.status, headers: privateHeaders });
  return Response.json(result.data, { headers: privateHeaders });
}

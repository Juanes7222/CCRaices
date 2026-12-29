"use server";

import { revalidatePath } from "next/cache";
import { panelRequest } from "../../api";

export async function markNotificationRead(id: string) {
  if (id.length > 96 || !/^[a-z0-9:-]+$/.test(id)) return { error: "Notificación no encontrada." };
  const result = await panelRequest(`/notifications/${encodeURIComponent(id)}/read`, {});
  if ("error" in result) return { error: result.error };
  revalidatePath("/notificaciones");
  return {};
}

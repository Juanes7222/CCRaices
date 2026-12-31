"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { accountRequest } from "../../account-api";

export async function markOrderNoticeRead(id: string): Promise<{ error?: string }> {
  if (typeof id !== "string" || id.length > 96 || !/^[a-z0-9:-]+$/.test(id)) return { error: "Notificación no encontrada." };
  const result = await accountRequest<void>(`/orders/notifications/${encodeURIComponent(id)}/read`, { method: "POST" });
  if ("error" in result) {
    if (result.status === 401) redirect("/mi-cuenta?siguiente=notificaciones");
    return { error: result.error };
  }
  revalidatePath("/mi-cuenta");
  revalidatePath("/mi-cuenta/notificaciones");
  return {};
}

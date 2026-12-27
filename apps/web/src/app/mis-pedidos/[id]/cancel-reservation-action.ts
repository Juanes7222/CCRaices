"use server";

import { revalidatePath } from "next/cache";
import type { CancelReservationResult } from "@ccraices/shared/orders";
import { accountRequest } from "../../account-api";

export async function cancelReservation(id: string): Promise<{ error?: string }> {
  const encoded = encodeURIComponent(id);
  const result = await accountRequest<CancelReservationResult>("/orders/" + encoded + "/cancel-reservation", {
    method: "POST",
  });
  if ("error" in result && result.status !== 409) return { error: result.error };
  revalidatePath("/mis-pedidos");
  revalidatePath("/mis-pedidos/" + encoded);
  return "error" in result ? { error: result.error } : {};
}

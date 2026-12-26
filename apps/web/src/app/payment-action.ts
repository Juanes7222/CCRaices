"use server";

import { revalidatePath } from "next/cache";
import type { SimulatedPaymentResult } from "@ccraices/shared/orders";
import { accountRequest } from "./account-api";

type State = { error?: string };

export async function simulatePayment(id: string, _state: State, form: FormData): Promise<State> {
  const path = "/orders/" + encodeURIComponent(id) + "/simulated-payment";
  const result = await accountRequest<SimulatedPaymentResult>(path, {
    method: "POST",
    body: { outcome: form.get("outcome") },
  });
  if ("error" in result) return { error: result.error };
  revalidatePath("/mis-pedidos");
  revalidatePath("/mis-pedidos/" + encodeURIComponent(id));
  return {};
}

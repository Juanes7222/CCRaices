"use server";

import type { QuoteRequest, ShippingQuote } from "@ccraices/shared/shipping";
import type { ConfirmOrderRequest, ConfirmOrderResult } from "@ccraices/shared/orders";
import { accountRequest } from "./account-api";

async function postCheckout<Result>(path: string, request: QuoteRequest, fallback: string): Promise<Result | { error: string }> {
  const origin = process.env.CATALOG_API_URL ?? "http://127.0.0.1:3001";
  try {
    const response = await fetch(new URL(path, origin), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (response.ok) return await response.json() as Result;
    if ([400, 404, 409, 503].includes(response.status)) {
      const { message } = await response.json();
      if (typeof message === "string") return { error: message };
    }
  } catch {
    // Keep the form intact while the API is unavailable.
  }
  return { error: fallback };
}

export async function registerQuote(request: QuoteRequest) {
  const result = await postCheckout<ShippingQuote>("/shipping/quote", request, "No pudimos registrar la cotización. Inténtalo de nuevo.");
  return "error" in result ? result : { quote: result };
}

export async function confirmOrder(request: ConfirmOrderRequest) {
  const result = await accountRequest<ConfirmOrderResult>("/orders", { method: "POST", body: request });
  if ("data" in result) return result.data;
  return result;
}

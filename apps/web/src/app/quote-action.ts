"use server";

import type { QuoteRequest, ShippingQuote } from "@ccraices/shared/shipping";

export async function registerQuote(request: QuoteRequest): Promise<{ quote: ShippingQuote } | { error: string }> {
  const origin = process.env.CATALOG_API_URL ?? "http://127.0.0.1:3001";
  try {
    const response = await fetch(new URL("/shipping/quote", origin), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (response.ok) return { quote: await response.json() };
    if (response.status === 400 || response.status === 409 || response.status === 503) {
      const { message } = await response.json();
      if (typeof message === "string") return { error: message };
    }
  } catch {
    // Keep the form intact while the API is unavailable.
  }
  return { error: "No pudimos registrar la cotización. Inténtalo de nuevo en unos minutos." };
}

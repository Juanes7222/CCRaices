"use server";

import { cookies } from "next/headers";
import { redirect, RedirectType } from "next/navigation";
import type { CustomerCart, CustomerCartLine } from "@ccraices/shared/customers";
import { accountRequest, customerCookie } from "./account-api";

type AccountFormState = { error?: string };
type Session = { token: string; expiresAt: string };

function accountDestination(value: FormDataEntryValue | null) {
  if (value === "carrito") return "/catalogo?carrito=1";
  if (value === "pedidos") return "/mis-pedidos";
  if (value === "notificaciones") return "/mi-cuenta/notificaciones";
  if (value === "proveedores") return "/proveedores";
  if (value === "registro-proveedor") return "/proveedores/registro";
  if (value === "administracion") return "/administracion/catalogo";
  if (value === "postulacion-proveedor") return "/proveedores/registro?modo=postulacion";
  return "/mi-cuenta";
}

async function rememberSession(session: Session) {
  (await cookies()).set(customerCookie, session.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(session.expiresAt),
  });
}

export async function submitAccount(_: AccountFormState, form: FormData): Promise<AccountFormState> {
  const registration = form.get("mode") === "register";
  const credentials = { email: form.get("email"), password: form.get("password") };
  const result = await accountRequest<Session>(registration ? "/customers/register" : "/customers/login", {
    method: "POST", anonymous: true,
    body: registration ? { ...credentials, name: form.get("name") } : credentials,
  });
  if ("error" in result) return { error: result.error };

  await rememberSession(result.data);
  if (form.get("next") === "inline") return {};
  redirect(accountDestination(form.get("next")), RedirectType.replace);
}

export async function signInWithGoogle(idToken: string, next: string): Promise<AccountFormState> {
  const result = await accountRequest<Session>("/customers/google", {
    method: "POST", anonymous: true, body: { idToken },
  });
  if ("error" in result) return { error: result.error };
  await rememberSession(result.data);
  if (next === "inline") return {};
  redirect(accountDestination(next), RedirectType.replace);
}

export async function linkGoogle(idToken: string): Promise<AccountFormState> {
  const result = await accountRequest("/customers/me/google", { method: "POST", body: { idToken } });
  return "error" in result ? { error: result.error } : {};
}

export async function signOut(): Promise<AccountFormState> {
  const result = await accountRequest<void>("/customers/logout", { method: "POST" });
  if ("error" in result && result.status !== 401) return { error: result.error };
  (await cookies()).delete(customerCookie);
  redirect("/mi-cuenta", RedirectType.replace);
}

export async function saveCustomerCart(lines: CustomerCartLine[]) {
  return accountRequest<CustomerCart>("/customers/me/cart", { method: "PUT", body: { lines } });
}

export async function loadCustomerCart() {
  return accountRequest<CustomerCart>("/customers/me/cart");
}

import "server-only";
import type { PqrsStaffMember } from "@ccraices/shared/pqrs";
import { cookies } from "next/headers";
import { cache } from "react";
import { apiRequest } from "../account-api";

export const inboxPath = "/gestion.html";
export const staffCookie = "raices_pqrs_session";
export const staffCookieOptions = {
  httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: inboxPath,
} as const;

export async function staffRequest<T>(
  path: string, options: { method?: "GET" | "POST"; body?: unknown } = {},
) {
  const token = (await cookies()).get(staffCookie)?.value;
  if (!token) return { status: 401, error: "Inicia sesión en la central de PQRS." };
  return apiRequest<T>(path, options, token);
}

export const readStaff = cache(() => staffRequest<PqrsStaffMember>("/support/staff/me"));

"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { internalRequest, secureCookie, sessionCookie } from "./api";

const sessionOptions = { httpOnly: true, secure: secureCookie, sameSite: "lax", path: "/" } as const;

export async function signIn(idToken: string) {
  const result = await internalRequest<{ token: string; expiresAt: string }>("/login", {
    method: "POST", public: true, body: { idToken },
  });
  if ("error" in result) return { error: result.error };
  (await cookies()).set(sessionCookie, result.data.token, { ...sessionOptions, expires: new Date(result.data.expiresAt) });
  redirect("/postulaciones");
}

export async function signOut() {
  await internalRequest("/logout", { method: "POST" });
  (await cookies()).set(sessionCookie, "", { ...sessionOptions, maxAge: 0 });
  redirect("/ingreso");
}

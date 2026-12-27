"use server";

import type { VerifiedMember, TeamPermission } from "@ccraices/shared/supplier-catalog";
import { revalidatePath } from "next/cache";
import { adminRequest } from "../../administracion/catalogo/access";

export async function checkEmail(email: string) {
  return adminRequest<VerifiedMember>("/permissions/verify", { email });
}

type Change = { action: "invite"; checkId: string; permissions: TeamPermission[] }
  | { action: "edit"; id: string; revision: number; permissions: TeamPermission[] }
  | { action: "remove"; id: string; revision: number; pending: boolean };

export async function changeTeam(change: Change) {
  const result = await adminRequest("/permissions", change);
  if ("error" in result) return result.error;
  revalidatePath("/proveedores", "layout");
  revalidatePath("/administracion/catalogo", "layout");
  return null;
}

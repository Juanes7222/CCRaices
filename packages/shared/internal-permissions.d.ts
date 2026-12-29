import type { CustomerProfile } from "./customers";
import labels from "./internal-permissions.json";

export type InternalPermission = {
  [Module in keyof typeof labels]: `${Module}.${keyof typeof labels[Module] & string}`;
}[keyof typeof labels];
export type InternalRole = "employee" | "a1" | "a2";

export interface InternalAccess {
  role: InternalRole | "legacy";
  permissions: InternalPermission[];
  canManageStaff: boolean;
}

export type InternalProfile = CustomerProfile & InternalAccess;

export interface InternalStaff {
  id: string;
  email: string;
  name: string;
  role: InternalRole;
  active: boolean;
  revision: number;
  permissions: InternalPermission[];
  history: { actor: string | null; reason: string; createdAt: string; active: boolean; permissions: InternalPermission[] }[];
}

export interface InternalStaffDirectory {
  members: InternalStaff[];
  delegable: InternalPermission[];
}

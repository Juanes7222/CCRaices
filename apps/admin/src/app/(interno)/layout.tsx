import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { readTeamMember } from "../api";
import { Brand, Monogram } from "../brand";
import { signOut } from "../session-actions";
import { Navigation, PageBar } from "./navigation";
import { centralPath } from "./central/filters";

export const dynamic = "force-dynamic";

export default async function InternalLayout({ children }: { children: ReactNode }) {
  const team = await readTeamMember();
  if ("error" in team) {
    if (team.status === 401 || team.status === 403) redirect("/ingreso");
    return <main className="workspace"><h1>Panel interno</h1><p role="alert">{team.error}</p><a href={centralPath}>Reintentar</a></main>;
  }
  return <div className="panel">
    <aside className="rail">
      <Link className="home" href={centralPath}><Brand /></Link>
      <Navigation canManageStaff={team.data.canManageStaff} permissions={team.data.permissions} role={team.data.role} />
      <div className="member">
        <Monogram name={team.data.name} />
        <div><strong title={team.data.name}>{team.data.name}</strong><small>{({ a1: "Administrador A1", a2: "Administrador A2", employee: "Empleado", legacy: "Equipo de Raíces" })[team.data.role]}</small></div>
        <form action={signOut}><button className="icon-button" title="Cerrar sesión" aria-label="Cerrar sesión"><LogOut /></button></form>
      </div>
    </aside>
    <div className="content">
      <PageBar />
      <main className="workspace">{children}</main>
    </div>
  </div>;
}

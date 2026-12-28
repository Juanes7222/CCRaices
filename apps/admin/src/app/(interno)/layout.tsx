import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { readTeamMember } from "../api";
import { Brand, Monogram } from "../brand";
import { signOut } from "../session-actions";
import { Navigation, PageBar } from "./navigation";

export const dynamic = "force-dynamic";

export default async function InternalLayout({ children }: { children: ReactNode }) {
  const team = await readTeamMember();
  if ("error" in team) {
    if (team.status === 401 || team.status === 403) redirect("/ingreso");
    return <main className="workspace"><h1>Panel interno</h1><p role="alert">{team.error}</p><a href="/postulaciones">Reintentar</a></main>;
  }
  return <div className="panel">
    <aside className="rail">
      <Link className="home" href="/postulaciones"><Brand /></Link>
      <Navigation />
      <div className="member">
        <Monogram name={team.data.name} />
        <div><strong title={team.data.name}>{team.data.name}</strong><small>Equipo de Raíces</small></div>
        <form action={signOut}><button className="icon-button" title="Cerrar sesión" aria-label="Cerrar sesión"><LogOut /></button></form>
      </div>
    </aside>
    <div className="content">
      <PageBar />
      <main className="workspace">{children}</main>
    </div>
  </div>;
}

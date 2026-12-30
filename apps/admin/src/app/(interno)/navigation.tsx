"use client";

import { useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChartNoAxesCombined, ChevronRight, Files, Inbox, ListChecks, RefreshCw, Users } from "lucide-react";
import type { InternalAccess } from "@ccraices/shared/internal-permissions";
import { applicationsPath, applicationUrl, readFilters } from "./postulaciones/filters";
import { centralPath } from "./central/filters";
import { NotificationLink } from "./notificaciones/notices-client";

const documentsUrl = applicationUrl({ status: "documents" });

export function Navigation({ canManageStaff, permissions, role }: InternalAccess) {
  const documents = useSearchParams().get("estado") === "documents";
  const pathname = usePathname();
  const applications = pathname.startsWith(applicationsPath);
  return <nav className="navigation" aria-label="Panel interno">
    <span>Trabajo interno</span>
    <Link href={centralPath} aria-current={pathname === centralPath || pathname.startsWith(centralPath + "/") ? "page" : undefined}><ListChecks />Central</Link>
    <NotificationLink />
    {(role === "a1" || role === "a2") && <Link href="/reportes" aria-current={pathname === "/reportes" ? "page" : undefined}><ChartNoAxesCombined />Reportes</Link>}
    {permissions.includes("applications.read") && <Link href={applicationsPath} aria-current={applications && !documents ? "page" : undefined}><Inbox />Postulaciones</Link>}
    {permissions.includes("applications.read") && permissions.includes("documents.read") &&
      <Link href={documentsUrl} aria-current={applications && documents ? "page" : undefined}><Files />Documentos</Link>}
    {canManageStaff && <Link href="/equipo" aria-current={pathname === "/equipo" ? "page" : undefined}><Users />Equipo</Link>}
  </nav>;
}

export function PageBar() {
  const router = useRouter();
  const pathname = usePathname();
  const central = pathname === centralPath;
  const managedCase = pathname.startsWith(centralPath + "/");
  const notifications = pathname === "/notificaciones";
  const staff = pathname === "/equipo";
  const detail = pathname.startsWith(applicationsPath + "/");
  const params = useSearchParams();
  const fromCentral = params.get("desde") === "central";
  const filters = readFilters(Object.fromEntries(params));
  const [pending, start] = useTransition();
  const title = pathname === "/reportes" ? "Reportes" : notifications ? "Notificaciones" : staff ? "Equipo" : central || managedCase || fromCentral
    ? "Central" : filters.status === "documents" ? "Documentos" : "Postulaciones";
  return <header className="page-bar">
    <nav aria-label="Ubicación">
      <span>Panel interno</span><ChevronRight />
      {detail || managedCase ? <><Link href={fromCentral || managedCase ? centralPath : applicationUrl(filters)}>{title}</Link><ChevronRight /><strong>Expediente</strong></> : <strong>{title}</strong>}
    </nav>
    <button type="button" className="refresh" disabled={pending} onClick={() => start(() => router.refresh())}>
      <RefreshCw /><span aria-live="polite">{pending ? "Actualizando…" : "Actualizar"}</span>
    </button>
  </header>;
}

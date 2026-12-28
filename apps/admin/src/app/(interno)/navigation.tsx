"use client";

import { useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Files, Inbox, RefreshCw } from "lucide-react";
import { applicationsPath, applicationUrl, readFilters } from "./postulaciones/filters";

const documentsUrl = applicationUrl({ status: "documents" });

export function Navigation() {
  const documents = useSearchParams().get("estado") === "documents";
  return <nav className="navigation" aria-label="Proveedores">
    <span>Proveedores</span>
    <Link href={applicationsPath} aria-current={!documents ? "page" : undefined}><Inbox />Postulaciones</Link>
    <Link href={documentsUrl} aria-current={documents ? "page" : undefined}><Files />Documentos</Link>
  </nav>;
}

export function PageBar() {
  const router = useRouter();
  const detail = usePathname() !== applicationsPath;
  const filters = readFilters(Object.fromEntries(useSearchParams()));
  const [pending, start] = useTransition();
  const title = filters.status === "documents" ? "Documentos" : "Postulaciones";
  return <header className="page-bar">
    <nav aria-label="Ubicación">
      <span>Panel interno</span><ChevronRight />
      {detail ? <><Link href={applicationUrl(filters)}>{title}</Link><ChevronRight /><strong>Expediente</strong></> : <strong>{title}</strong>}
    </nav>
    <button type="button" className="refresh" disabled={pending} onClick={() => start(() => router.refresh())}>
      <RefreshCw /><span aria-live="polite">{pending ? "Actualizando…" : "Actualizar"}</span>
    </button>
  </header>;
}

import type { ReactNode } from "react";
import { PortalShell } from "../../proveedores/portal-shell";
import { CatalogWorkspace } from "../../proveedores/tienda/catalog-ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Postulaciones de proveedores | Raíces", robots: { index: false, follow: false } };

export default function ApplicationsLayout({ children }: { children: ReactNode }) {
  return <PortalShell>
    <CatalogWorkspace current="applications">{children}</CatalogWorkspace>
  </PortalShell>;
}

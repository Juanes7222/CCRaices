import type { ReactNode } from "react";
import { PortalShell } from "../../proveedores/portal-shell";
import { CatalogWorkspace } from "../../proveedores/tienda/catalog-ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Revisión de catálogo | Raíces", robots: { index: false, follow: false } };

export default function CatalogAdminLayout({ children }: { children: ReactNode }) {
  return <PortalShell>
    <CatalogWorkspace current="review">{children}</CatalogWorkspace>
  </PortalShell>;
}

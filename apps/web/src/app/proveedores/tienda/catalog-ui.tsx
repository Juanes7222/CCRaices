import type { ReactNode } from "react";
import { WorkspaceMotion } from "../../view-motion";
import Image from "next/image";
import { ArrowLeft, ArrowUpRight, ClipboardCheck, ClipboardList, Files, House, Package, ShoppingBag, Store, UsersRound, Settings } from "lucide-react";
import { StoreLink as Link } from "../../store-link";
import { loadCatalog } from "../../storefront";
import type { SupplierCatalogAccess } from "@ccraices/shared/supplier-catalog";
import { accountRequest } from "../../account-api";
import { catalogAdminPath, readCatalogAdminAccess } from "../../administracion/catalogo/access";
import { applicationsPath } from "../../administracion/postulaciones/filters";
import { readStore } from "./catalog-data";
import styles from "../supplier.module.css";
import portal from "../portal.module.css";

export const catalogPath = "/proveedores/tienda";
export const requestsPath = catalogPath + "/solicitudes";
export function productPath(sku: string) {
  return catalogPath + "/producto?" + new URLSearchParams({ sku });
}

const sections = [
  ["home", "Inicio", "/proveedores", House],
  ["store", "Productos", catalogPath, Package],
  ["orders", "Pedidos", "/proveedores/pedidos", ShoppingBag],
  ["requests", "Solicitudes", requestsPath, ClipboardList],
  ["review", "Revisión", catalogAdminPath, ClipboardCheck],
  ["applications", "Postulaciones", applicationsPath, Files],
  ["team", "Equipo", "/proveedores/equipo", UsersRound],
] as const;

export function Back({ href, children, photoSku }: { href: string; children: ReactNode; photoSku?: string }) {
  return <Link className={styles.back} href={href} back photoSku={photoSku}><ArrowLeft aria-hidden />{children}</Link>;
}

export async function CatalogWorkspace({ current, view, children }: {
  current: typeof sections[number][0] | "settings"; view?: string; children: ReactNode;
}) {
  const administration = current === "review" || current === "applications";
  // Administrators may have access without belonging to a store.
  const [result, catalog] = await Promise.all([
    administration ? accountRequest<SupplierCatalogAccess>("/supplier/catalog") : readStore(),
    loadCatalog(),
  ]);
  const access = "data" in result ? result.data : undefined;
  const store = catalog.stores.find(item => item.id === access?.storeSlug);
  const permissions = await readCatalogAdminAccess(access?.storeSlug);
  return <div className={portal.frame}>
    <aside className={portal.rail} data-portal-rail>
      {access ? <Link href="/proveedores" className={portal.identity}>
        {store?.image ? <Image src={store.image} alt="" unoptimized width={46} height={46} /> : <Store aria-hidden />}
        <div><strong>{access.storeName}</strong><small>{permissions?.creator ? "Creador" : permissions?.owner ? "Dueño de tienda" : store ? "Local " + store.unit : "Mi tienda"}</small></div>
      </Link> : <div className={portal.identity}><Store aria-hidden /><strong>Administración</strong></div>}
      <div className={portal.navigation}>
        <nav aria-label="Gestión de tienda" className={portal.menu} data-portal-menu>
          {sections.filter(([key]) => {
            if (key === "review") return permissions.inbox;
            if (key === "applications") return permissions.creator;
            if (!access) return key === "home";
            if (key === "team") return permissions.creator || permissions.owner;
            if (key === "orders") return access.orders;
            if (key === "requests") return access.requests || access.createProduct;
            return true;
          }).map(([key, title, path, Icon]) =>
            <Link key={key} href={path} aria-current={current === key ? "page" : undefined}>
              <Icon aria-hidden />{title}
            </Link>)}
        </nav>
        <div className={portal.shortcuts}>
          {access && (permissions.creator || permissions.owner) && <Link href="/proveedores/configuracion"
            className={portal.settingsLink} aria-label="Configuración del negocio" aria-current={current === "settings" ? "page" : undefined}>
            <Settings aria-hidden /><span>Configuración</span>
          </Link>}
          {store && <Link href={"/tiendas/" + store.id} className={portal.publicShop} aria-label="Tienda pública">
            <Store aria-hidden /><span>Tienda pública</span><ArrowUpRight aria-hidden />
          </Link>}
        </div>
      </div>
    </aside>
    <WorkspaceMotion view={view} className={styles.workspace}>{children}</WorkspaceMotion>
  </div>;
}

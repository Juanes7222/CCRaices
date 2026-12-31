import { AccountShowcase } from "../account-showcase";
import { loadCatalog, Storefront } from "../storefront";
import type { SupplierRegistration } from "@ccraices/shared/suppliers";
import type { OrderNotificationCount } from "@ccraices/shared/orders";
import { accountRequest, readCustomer } from "../account-api";
import { AccountForm, SignOutForm } from "../account-form";
import { GoogleAccess } from "../google-access";
import { readCatalogAdminAccess, catalogAdminPath } from "../administracion/catalogo/access";
import { StoreLink } from "../store-link";
import { ArrowRight, Bell, ClipboardList, ShoppingBag, Store } from "lucide-react";
import { redirect } from "next/navigation";
import { loadCustomerAddresses } from "../address-actions";
import { AddressBook } from "./address-book";

export const metadata = { title: "Mi cuenta | Raíces" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ siguiente?: string }> }) {
  const { siguiente } = await searchParams;
  const [customer, { stores }] = await Promise.all([readCustomer(), loadCatalog()]);
  if (siguiente === "proveedores" && "data" in customer) redirect("/proveedores");
  if (siguiente === "administracion" && "data" in customer) redirect(catalogAdminPath);
  if (siguiente === "notificaciones" && "data" in customer) redirect("/mi-cuenta/notificaciones");
  const next = siguiente === "carrito" || siguiente === "pedidos" || siguiente === "proveedores" || siguiente === "administracion"
    || siguiente === "notificaciones"
    ? siguiente : "cuenta";
  const [adminAccess, registration, addresses, noticeCount] = "data" in customer ? await Promise.all([
    readCatalogAdminAccess(), accountRequest<SupplierRegistration>("/supplier/registration"), loadCustomerAddresses(),
    accountRequest<OrderNotificationCount>("/orders/notifications/count"),
  ]) : [];
  const unread = noticeCount && "data" in noticeCount ? noticeCount.data.unread : 0;
  const invitation = registration && "data" in registration && registration.data.invitation;
  const shops = stores.flatMap(({ id, name, unit, image }) => image ? [{ id, name, unit, image }] : []);
  const start = Math.max(0, shops.findIndex(shop => shop.id === "rosa"));
  return <Storefront destination={{ kind: "account" }}>
    <AccountShowcase shops={[...shops.slice(start), ...shops.slice(0, start)]}>
      {"data" in customer ? <>
        <h1>Mi cuenta</h1>
        <p className="account-intro">Hola, {customer.data.name}</p>
        <div className="account-links">
          <StoreLink href="/mis-pedidos"><ClipboardList />Mis pedidos <ArrowRight /></StoreLink>
          <StoreLink href="/mi-cuenta/notificaciones" prefetch={false}>
            <Bell aria-hidden />Notificaciones
            {unread > 0 && <span className="account-notice-count">{unread} <span className="sr-only">sin leer</span></span>}
            <ArrowRight aria-hidden />
          </StoreLink>
          <StoreLink href="/catalogo?carrito=1"><ShoppingBag />Mi carrito <ArrowRight /></StoreLink>
          {invitation ? <StoreLink href="/proveedores/registro"><Store />Invitación a {invitation.storeName} <ArrowRight /></StoreLink>
            : <StoreLink href="/proveedores"><Store />Portal de proveedores <ArrowRight /></StoreLink>}
          {adminAccess?.inbox && <StoreLink href={catalogAdminPath}><ClipboardList />Revisión de catálogo <ArrowRight /></StoreLink>}
        </div>
        {addresses && ("error" in addresses ? <p className="account-error" role="alert">{addresses.error}</p>
          : <AddressBook addresses={addresses.data} />)}
        <section className="linked-access" aria-label="Método de acceso">
          {customer.data.googleConnected ? <small>Google vinculado</small> : <GoogleAccess link />}
        </section>
        <SignOutForm />
      </> : <>
        {customer.status !== 401 && <p className="account-error" role="alert">{customer.error}</p>}
        <AccountForm next={next} />
        {next === "proveedores" && <StoreLink className="text-link" href="/proveedores/registro">Crear cuenta de proveedor</StoreLink>}
      </>}
    </AccountShowcase>
  </Storefront>;
}

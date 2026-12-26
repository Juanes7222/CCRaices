import { AccountShowcase } from "../account-showcase";
import { loadCatalog, Storefront } from "../storefront";
import { readCustomer } from "../account-api";
import { AccountForm, SignOutForm } from "../account-form";
import { GoogleAccess } from "../google-access";
import { StoreLink } from "../store-link";
import { ArrowRight, ClipboardList, ShoppingBag } from "lucide-react";

export const metadata = { title: "Mi cuenta | Raíces" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ siguiente?: string }> }) {
  const { siguiente } = await searchParams;
  const [customer, { stores }] = await Promise.all([readCustomer(), loadCatalog()]);
  const next = siguiente === "carrito" || siguiente === "pedidos" ? siguiente : "cuenta";
  const shops = stores.flatMap(({ id, name, unit, image }) => image ? [{ id, name, unit, image }] : []);
  const start = Math.max(0, shops.findIndex(shop => shop.id === "rosa"));
  return <Storefront destination={{ kind: "account" }}>
    <AccountShowcase shops={[...shops.slice(start), ...shops.slice(0, start)]}>
      {"data" in customer ? <>
        <h1>Mi cuenta</h1>
        <p className="account-intro">Hola, {customer.data.name}</p>
        <div className="account-links">
          <StoreLink href="/mis-pedidos"><ClipboardList />Mis pedidos <ArrowRight /></StoreLink>
          <StoreLink href="/catalogo?carrito=1"><ShoppingBag />Mi carrito <ArrowRight /></StoreLink>
        </div>
        <section className="linked-access" aria-label="Método de acceso">
          {customer.data.googleConnected ? <small>Google vinculado</small> : <GoogleAccess link />}
        </section>
        <SignOutForm />
      </> : <>
        {customer.status !== 401 && <p className="account-error" role="alert">{customer.error}</p>}
        <AccountForm next={next} />
      </>}
    </AccountShowcase>
  </Storefront>;
}

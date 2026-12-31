import type { OrderListItem } from "@ccraices/shared/orders";
import { redirect } from "next/navigation";
import { ArrowRight, ChevronLeft, CircleHelp, ShoppingBag } from "lucide-react";
import { accountRequest } from "../account-api";
import { loadCatalog, Storefront } from "../storefront";
import { StoreLink } from "../store-link";
import { OrderList } from "./order-list";
import styles from "./orders.module.css";

export const metadata = { title: "Mis pedidos | Raíces" };

export default async function OrdersPage() {
  const [result, { products }] = await Promise.all([accountRequest<OrderListItem[]>("/orders"), loadCatalog()]);
  if ("error" in result && result.status === 401) redirect("/mi-cuenta?siguiente=pedidos");
  const photos = new Map(products.map(item => [`${item.storeId}:${item.sku}`, item.image]));

  return <Storefront destination={{ kind: "orders" }}>
    <section className={`commerce orders-page ${styles.page}`}>
      <div className={`order-history ${styles.content}`}>
        <div className={styles.navigation}>
          <StoreLink href="/mi-cuenta" back><ChevronLeft aria-hidden />Mi cuenta</StoreLink>
          <StoreLink href="/atencion-al-cliente"><CircleHelp aria-hidden />Atención al cliente</StoreLink>
        </div>
        <h1>Mis pedidos</h1>
        {"error" in result ? <p className="account-error" role="alert">{result.error}</p> : result.data.length === 0 ? <div className={styles.empty}>
          <ShoppingBag aria-hidden />
          <p>Aún no tienes pedidos.</p>
          <StoreLink className="btn primary" href="/catalogo">Explorar catálogo <ArrowRight /></StoreLink>
        </div> : <OrderList orders={result.data.map(order => ({
          ...order, photo: order.firstProduct ? photos.get(`${order.storeId}:${order.firstProduct.sku}`) : null,
        }))} />}
      </div>
    </section>
  </Storefront>;
}

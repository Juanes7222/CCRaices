import type { OrderNotification, OrderNotifications } from "@ccraices/shared/orders";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { redirect } from "next/navigation";
import { accountRequest } from "../../account-api";
import { StoreLink } from "../../store-link";
import { Storefront } from "../../storefront";
import { MarkRead } from "./mark-read";
import styles from "./notices.module.css";

export const metadata = { title: "Notificaciones | Raíces" };

const path = "/mi-cuenta/notificaciones";
const titles = {
  shipped: "Pedido despachado",
  update: "Novedad del envío",
  delivered: "Pedido entregado",
  return_approved: "Devolución aprobada",
  return_rejected: "Devolución rechazada",
} satisfies Record<OrderNotification["kind"], string>;
const date = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ pagina?: string | string[] }> }) {
  const { pagina } = await searchParams;
  const page = typeof pagina === "string" && /^[1-9]\d{0,3}$/.test(pagina) ? Number(pagina) : 1;
  const result = await accountRequest<OrderNotifications>(`/orders/notifications?page=${page}`);
  if ("error" in result && result.status === 401) redirect("/mi-cuenta?siguiente=notificaciones");

  return <Storefront destination={{ kind: "account" }}>
    <section className="commerce orders-page">
      <div className={styles.content}>
        <StoreLink href="/mi-cuenta" className="text-link" back prefetch={false}><ChevronLeft aria-hidden />Mi cuenta</StoreLink>
        <h1>Notificaciones</h1>
        {"error" in result ? <p role="alert" className="account-error">{result.error}</p> : <>
          {result.data.entries.length === 0 ? <p className="account-intro">
            {page === 1 ? "Aún no tienes avisos de tus pedidos." : "No hay avisos en esta página."}
          </p> : <ul aria-label="Avisos de tus pedidos" className={styles.entries}>
            {result.data.entries.map(entry => <li key={entry.id} className={styles.entry}>
              <div>
                <div className={styles.title}>
                  <h2>{titles[entry.kind]}</h2>
                  {!entry.readAt && <span className={styles.unread}>Sin leer</span>}
                </div>
                <p className={styles.details}>{entry.storeName} · <time dateTime={entry.createdAt}>{date.format(new Date(entry.createdAt))}</time></p>
                {entry.note && <p className={styles.note}>{entry.note}</p>}
                <StoreLink href={`/mis-pedidos/${entry.orderId}${entry.kind.startsWith("return_") ? "#order-returns" : ""}`}
                  className="text-link" prefetch={false}>
                  Ver pedido {entry.orderId.slice(0, 8).toUpperCase()} <ArrowRight aria-hidden />
                </StoreLink>
              </div>
              {!entry.readAt && <MarkRead id={entry.id} />}
            </li>)}
          </ul>}
          {(page > 1 || result.data.hasMore) && <nav className={styles.pagination} aria-label="Páginas de notificaciones">
            {page > 1 && <StoreLink href={page === 2 ? path : `${path}?pagina=${page - 1}`} className="text-link" back prefetch={false}>
              <ChevronLeft aria-hidden />Anterior
            </StoreLink>}
            <span>Página {page}</span>
            {result.data.hasMore && page < 9999 && <StoreLink href={`${path}?pagina=${page + 1}`} className="text-link" prefetch={false}>
              Siguiente<ChevronRight aria-hidden />
            </StoreLink>}
          </nav>}
        </>}
      </div>
    </section>
  </Storefront>;
}

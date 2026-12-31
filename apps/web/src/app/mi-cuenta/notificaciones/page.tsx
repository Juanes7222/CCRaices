import type { OrderNotification, OrderNotificationCount, OrderNotifications } from "@ccraices/shared/orders";
import {
  ArrowRight, Bell, CheckCheck, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, CircleX,
  MessageSquareText, PackageCheck, ShoppingBag, Truck,
} from "lucide-react";
import { redirect } from "next/navigation";
import { accountRequest } from "../../account-api";
import layout from "../../mis-pedidos/orders.module.css";
import { StoreLink } from "../../store-link";
import { Storefront } from "../../storefront";
import { MarkRead } from "./mark-read";
import styles from "./notices.module.css";

export const metadata = { title: "Notificaciones | Raíces" };

const path = "/mi-cuenta/notificaciones";
const events = {
  shipped: { title: "Pedido despachado", Icon: Truck },
  update: { title: "Novedad del envío", Icon: MessageSquareText },
  delivered: { title: "Pedido entregado", Icon: PackageCheck },
  return_approved: { title: "Devolución aprobada", Icon: CircleCheck },
  return_rejected: { title: "Devolución rechazada", Icon: CircleX },
} satisfies Record<OrderNotification["kind"], { title: string; Icon: typeof Truck }>;

const timeZone = "America/Bogota";
const day = new Intl.DateTimeFormat("es-CO", { dateStyle: "long", timeZone });
const time = new Intl.DateTimeFormat("es-CO", { timeStyle: "short", timeZone });
const filters = [
  { key: "todas", label: "Todas", query: "", empty: "Aún no tienes avisos de tus pedidos." },
  { key: "sin-leer", label: "Sin leer", query: "&filter=unread", empty: "Estás al día" },
  { key: "leidas", label: "Leídas", query: "&filter=read", empty: "Aún no has marcado avisos como leídos." },
] as const;

function inbox(filter: typeof filters[number]["key"], page = 1) {
  const params = new URLSearchParams();
  if (filter !== "todas") params.set("estado", filter);
  if (page > 1) params.set("pagina", String(page));
  return params.size ? path + "?" + params : path;
}

function Note({ text }: { text: string }) {
  const compact = text.replace(/\s+/g, " ").trim();
  if (compact.length <= 140) return <p className={styles.note}>{compact}</p>;
  const preview = Array.from(compact).slice(0, 130).join("").replace(/\s+\S*$/, "");
  return <details className={styles.more}>
    <summary>
      <span className={styles.preview}>{preview}… <strong>Ver más</strong></span>
      <strong>Ver menos</strong>
      <ChevronDown aria-hidden />
    </summary>
    <p className={styles.note}>{text}</p>
  </details>;
}

function Notice({ entry }: { entry: OrderNotification }) {
  const { Icon, title } = events[entry.kind];
  const code = entry.orderId.slice(0, 8).toUpperCase();
  const anchor = entry.kind.startsWith("return_") ? "#order-returns" : "";
  return <div className={styles.card} data-read={Boolean(entry.readAt)}>
    <div className={styles.icon}>
      <Icon aria-hidden />
      {!entry.readAt && <span className="sr-only">Sin leer</span>}
    </div>
    <div className={styles.body}>
      <h2>{title}</h2>
      <div className={styles.info}>
        <span>{entry.storeName}</span>
        <StoreLink href={`/mis-pedidos/${entry.orderId}${anchor}`} aria-label={`Ver pedido ${code}`} prefetch={false}>
          Pedido #{code} <ArrowRight aria-hidden />
        </StoreLink>
      </div>
    </div>
    <time dateTime={entry.createdAt} title={day.format(new Date(entry.createdAt))}>{time.format(new Date(entry.createdAt))}</time>
    {entry.note && <Note text={entry.note} />}
    {!entry.readAt && <MarkRead id={entry.id} />}
  </div>;
}

function Feed({ entries }: { entries: OrderNotification[] }) {
  const now = Date.now();
  const today = day.format(now);
  const yesterday = day.format(now - 86_400_000);
  return <ul aria-label="Avisos de tus pedidos" className={styles.entries}>
    {entries.map((entry, index) => {
      const date = day.format(new Date(entry.createdAt));
      const firstOfDay = !index || date !== day.format(new Date(entries[index - 1].createdAt));
      return <li key={entry.id}>
        {firstOfDay && <p className={styles.day}>{date === today ? "Hoy" : date === yesterday ? "Ayer" : date}</p>}
        <Notice entry={entry} />
      </li>;
    })}
  </ul>;
}

type Params = { pagina?: string | string[]; estado?: string | string[] };

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { pagina, estado } = await searchParams;
  const page = typeof pagina === "string" && /^[1-9]\d{0,3}$/.test(pagina) ? Number(pagina) : 1;
  const active = filters.find(filter => filter.key === estado) ?? filters[0];
  const [result, count] = await Promise.all([
    accountRequest<OrderNotifications>(`/orders/notifications?page=${page}${active.query}`),
    accountRequest<OrderNotificationCount>("/orders/notifications/count"),
  ]);
  if ("error" in result && result.status === 401) redirect("/mi-cuenta?siguiente=notificaciones");
  const unread = "data" in count ? count.data.unread : 0;

  return <Storefront destination={{ kind: "account" }}>
    <section className={`commerce orders-page ${layout.page}`}>
      <div className={`${layout.content} ${styles.content}`}>
        <div className={layout.navigation}>
          <StoreLink href="/mi-cuenta" back prefetch={false}><ChevronLeft aria-hidden />Mi cuenta</StoreLink>
          <StoreLink href="/mis-pedidos" prefetch={false}><ShoppingBag aria-hidden />Mis pedidos</StoreLink>
        </div>
        <h1>Notificaciones</h1>
        <nav aria-label="Filtrar notificaciones" className={`${layout.filters} ${styles.filters}`}>
          {filters.map(filter => <StoreLink key={filter.key} href={inbox(filter.key)} filter prefetch={false}
            aria-current={active === filter ? "page" : undefined}>
            {filter.label}
            {filter.key === "sin-leer" && unread > 0 && <span className="account-notice-count">{unread}</span>}
          </StoreLink>)}
        </nav>
        {"error" in result ? <p role="alert" className="account-error">{result.error}</p> : <>
          {result.data.entries.length ? <Feed entries={result.data.entries} /> : <div className={layout.empty}>
            {active.key === "sin-leer" ? <CheckCheck aria-hidden /> : <Bell aria-hidden />}
            <p>{page > 1 ? "No hay más avisos." : active.empty}</p>
            {active.key === "todas" && page === 1
              ? <StoreLink href="/mis-pedidos" className="text-link" prefetch={false}>Ver mis pedidos <ArrowRight aria-hidden /></StoreLink>
              : <StoreLink href={path} className="text-link" filter prefetch={false}>Ver todas <ArrowRight aria-hidden /></StoreLink>}
          </div>}
          {(page > 1 || result.data.hasMore) && <nav className={styles.pagination} aria-label="Páginas de notificaciones">
            {page > 1 && <StoreLink href={inbox(active.key, page - 1)} className="text-link" back prefetch={false}>
              <ChevronLeft aria-hidden />Anterior
            </StoreLink>}
            <span>Página {page}</span>
            {result.data.hasMore && page < 9999 && <StoreLink href={inbox(active.key, page + 1)} className="text-link" prefetch={false}>
              Siguiente<ChevronRight aria-hidden />
            </StoreLink>}
          </nav>}
        </>}
      </div>
    </section>
  </Storefront>;
}

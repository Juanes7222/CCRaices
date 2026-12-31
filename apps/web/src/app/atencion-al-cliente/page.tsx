import { randomUUID } from "node:crypto";
import type { PqrsOrder } from "@ccraices/shared/pqrs";
import Image from "next/image";
import { ArrowRight, Plus } from "lucide-react";
import { accountRequest, readCustomer } from "../account-api";
import { money } from "../../data/market";
import { StoreLink } from "../store-link";
import { Storefront } from "../storefront";
import { PqrsForms } from "./pqrs-forms";
import { Parcel } from "./parcel";

export const metadata = { title: "Atención al cliente y PQRS | Raíces" };

const orderDate = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "America/Bogota" });
const paymentDate = new Intl.DateTimeFormat("es-CO", { dateStyle: "short", timeStyle: "short", timeZone: "America/Bogota" });
const outcomeLabel = { approved: "Aprobado", rejected: "Rechazado", expired: "Reserva vencida" };

const questions = [
  ["¿Qué tipo de solicitud elijo?", "Elige petición para pedir información, queja para reportar la atención recibida, reclamo para solicitar una solución o sugerencia para proponer una mejora. También puedes elegir un motivo específico, como garantía o devolución."],
  ["¿Necesito una cuenta para radicar?", "Puedes radicar y consultar como visitante. Solo necesitas iniciar sesión si quieres vincular una compra a tu solicitud."],
  ["¿Cómo asocio un pedido?", "Inicia sesión y elige tu pedido en el formulario. Podrás indicar el producto o el intento de pago. También puedes abrir la compra en Mis pedidos y elegir «Pedir ayuda con este pedido»."],
  ["¿Dónde encuentro mi código privado?", "Aparece una sola vez en el comprobante al radicar. Guarda una copia junto con el radicado. Necesitarás ambos datos para consultar el estado."],
];

export default async function SupportPage({ searchParams }: { searchParams: Promise<{ pedido?: string; motivo?: string }> }) {
  const { pedido, motivo } = await searchParams;
  const result = await readCustomer();
  const customer = "data" in result ? result.data : undefined;
  const history = customer ? await accountRequest<PqrsOrder[]>("/support/cases/orders") : undefined;
  const orders = history && "data" in history ? history.data.map(order => ({
    id: order.id,
    delivered: order.delivered,
    label: "#" + order.id.slice(0, 8).toUpperCase() + " " + order.storeName + ", " + orderDate.format(new Date(order.createdAt)),
    products: order.products.map(product => ({
      value: product.id,
      title: product.name,
      detail: product.variant ? "Variante " + product.variant : "Estándar",
      extra: product.sku.toUpperCase(),
    })),
    payments: order.payments.map(payment => ({
      value: payment.outcome,
      title: outcomeLabel[payment.outcome],
      detail: paymentDate.format(new Date(payment.createdAt)),
      extra: money(order.totalCop),
    })),
  })) : [];
  const selectedOrder = orders.find(order => order.id === pedido)?.id ?? "";
  const cancellationRequest = !!selectedOrder && motivo === "cancelacion";
  return <Storefront destination={{ kind: "support" }}>
    <section className="support-page">
      <header className="support-header">
        <Image src="/imagenes/bastidor.webp" alt="" fill preload unoptimized />
        <div className="support-inner">
          <p>Atención al cliente</p>
          <h1>¿Cómo podemos<br />ayudarte?</h1>
        </div>
      </header>
      <div className="support-inner support-grid">
        <PqrsForms orders={orders} selectedOrder={selectedOrder} requestKey={randomUUID()}
          cancellationRequest={cancellationRequest} key={selectedOrder + (cancellationRequest ? "-cancelacion" : "")}
          historyStatus={!history ? "guest" : "error" in history ? "unavailable" : "loaded"} />
        <aside className="support-sidebar">
          <StoreLink className="support-orders" href="/mis-pedidos">
            <div>
              <h2>¿Buscas tu pedido?</h2>
              <span>Ir a Mis pedidos <ArrowRight aria-hidden /></span>
            </div>
            <Parcel />
          </StoreLink>
          <section className="support-faq" aria-labelledby="support-faq">
            <h2 id="support-faq">Preguntas frecuentes</h2>
            {questions.map(([question, answer]) => <details key={question}>
              <summary>{question}<Plus aria-hidden /></summary>
              <p>{answer}</p>
            </details>)}
          </section>
        </aside>
      </div>
    </section>
  </Storefront>;
}

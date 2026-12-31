import { randomUUID } from "node:crypto";
import type { FulfillmentStage, FulfillmentStatus, SupplierOrderDetail } from "@ccraices/shared/orders";
import workflow from "@ccraices/shared/pqrs-workflow.json";
import { ArrowLeft, Check, MapPin, Package, PackageOpen, Truck } from "lucide-react";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import { accountRequest } from "../../../account-api";
import { FulfillmentBadge, OrderTracking } from "../../../order-tracking";
import { StoreLink as Link } from "../../../store-link";
import { loadCatalog } from "../../../storefront";
import { money } from "../../../../data/market";
import { FulfillmentForm } from "../fulfillment-form";
import { ShipmentRecords } from "../shipment-records";
import { ShipmentUpdateForm } from "../shipment-update-form";
import { orderDate, orderQuery, queryString } from "../filters";
import { CatalogWorkspace } from "../../tienda/catalog-ui";
import styles from "../../supplier.module.css";

const preparationStage: Record<FulfillmentStatus, FulfillmentStage | null> = {
  awaiting_preparation: "preparing", preparing: "ready", ready: "shipped", shipped: null, delivered: null,
};

function SupplierReturns({ requests }: { requests: SupplierOrderDetail["returnRequests"] }) {
  if (!requests.length) return null;
  return <section className={styles.panel} aria-labelledby="supplier-returns">
    <h2 id="supplier-returns"><PackageOpen aria-hidden />Devoluciones</h2>
    <ul className={styles.returns}>{requests.map(request => {
      const steps = [
        { label: "Solicitud recibida", at: request.createdAt },
        { label: request.outcome === "approved" ? "Aprobada por Atención" : "Rechazada por Atención", at: request.decidedAt },
        { label: "Producto recibido", at: request.receivedAt },
        { label: "Reembolso confirmado", at: request.refundedAt },
      ];
      return <li key={request.reference}>
        <strong>{request.product}</strong>
        <small>{request.reference}</small>
        {steps.map(step => step.at && <div key={step.label}>
          <span>{step.label}</span><time dateTime={step.at}>{orderDate.format(new Date(step.at))}</time>
        </div>)}
        {!request.outcome && <p>{request.status === "filed" ? "Pendiente de revisión por Atención" : workflow.status[request.status]}</p>}
        {request.outcome === "approved" && !request.refundedAt && <p>
          {request.receivedAt ? "Reembolso pendiente" : "Pendiente de recepción"}
        </p>}
      </li>;
    })}</ul>
  </section>;
}

export default async function SupplierOrderPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ pagina?: string; estado?: string }>;
}) {
  const { id } = await params;
  const { page, status } = orderQuery(await searchParams);
  const result = await accountRequest<SupplierOrderDetail>("/supplier/orders/" + encodeURIComponent(id));
  if ("error" in result) {
    if (result.status === 401) redirect("/proveedores/registro?modo=ingreso");
    if (result.status === 403) redirect("/proveedores/registro");
    if (result.status === 404) notFound();
    return <CatalogWorkspace current="orders"><Link href="/proveedores/pedidos" className="text-link">Pedidos de tienda</Link>
      <p className={styles.error} role="alert">{result.error}</p></CatalogWorkspace>;
  }
  const order = result.data;
  const stage = preparationStage[order.fulfillmentStatus];
  const shipped = order.fulfillmentStatus === "shipped";
  const delivered = order.fulfillmentStatus === "delivered";
  const place = order.municipality === order.department ? order.department : order.municipality + ", " + order.department;
  const images = new Map((await loadCatalog()).products.map(product => [product.sku, product.image]));
  return <CatalogWorkspace current="orders">
    <Link href={"/proveedores/pedidos" + queryString(status, page)} className={styles.back} back>
      <ArrowLeft aria-hidden /> Volver a pedidos
    </Link>
    <header className={styles.title}>
      <h1>Pedido #{order.id.slice(0, 8).toUpperCase()}</h1>
      <FulfillmentBadge status={order.fulfillmentStatus} />
      <p>{order.storeName} <time dateTime={order.createdAt}>{orderDate.format(new Date(order.createdAt))}</time></p>
    </header>
    <div className={styles.detail}>
      <div className={styles.sections}>
        <SupplierReturns requests={order.returnRequests} />
        <section className={styles.panel} aria-labelledby="supplier-products">
          <h2 id="supplier-products"><Package aria-hidden /> Productos</h2>
          <ul className={styles.lines}>{order.lines.map(line => {
            const image = images.get(line.sku);
            return <li key={line.sku + ":" + (line.variant ?? "")}>
              {image ? <Image src={image} width={68} height={68} alt="" unoptimized /> : <Package aria-hidden />}
              <div><strong>{line.name}</strong>
                <small>{line.variant ? line.variant + " / " + line.sku : line.sku}</small>
                <span>{line.count} × {money(line.price)}</span>
              </div>
              <strong>{money(line.count * line.price)}</strong>
            </li>;
          })}</ul>
          <p className={styles.subtotal}>Subtotal de productos <strong>{money(order.subtotalCop)} COP</strong></p>
        </section>
        <section className={styles.panel} aria-labelledby="supplier-delivery">
          <h2 id="supplier-delivery"><MapPin aria-hidden /> Entrega</h2>
          <address><strong>{place}</strong><br />{order.addressLine}{order.addressDetails && <><br />{order.addressDetails}</>}</address>
          <p className={styles.carrier}><Truck aria-hidden /> {order.carrier}</p>
        </section>
      </div>
      <section className={styles.progress} aria-labelledby="supplier-tracking">
        <h2 id="supplier-tracking">{stage ? "Preparación y despacho" : delivered ? "Entrega confirmada" : "Despacho completado"}</h2>
        {stage && <ol className={styles.fulfillmentSteps} aria-label="Pasos del pedido">
          {(["preparing", "ready", "shipped"] as const).map((key, index) => {
            const complete = order.fulfillmentEvents.some(event => event.stage === key);
            return <li key={key} aria-current={key === stage ? "step" : undefined} data-done={complete}>
              <span>{complete ? <Check aria-label="Completado" /> : index + 1}</span>
              {["Preparación", "Listo", "Despacho"][index]}
            </li>;
          })}
        </ol>}
        {order.fulfillmentEvents.length > 0 && <div aria-live="polite">
          <OrderTracking events={order.fulfillmentEvents} />
        </div>}
        {stage && <FulfillmentForm key={stage} id={id} stage={stage} requestId={randomUUID()} />}
        {shipped && <ShipmentUpdateForm id={id} requestId={randomUUID()} />}
        {(shipped || delivered) && <ShipmentRecords id={id} records={order.shipmentRecords} delivered={delivered} />}
        {shipped && <section className={styles.shipmentRecords} aria-labelledby="confirm-delivery">
          <h3 id="confirm-delivery">Confirmar entrega</h3>
          {order.shipmentRecords.deliveryEvidence ? <FulfillmentForm id={id} stage="delivered" requestId={randomUUID()} />
            : <p>Guarda la evidencia de entrega del pedido para habilitar la confirmación.</p>}
        </section>}
      </section>
    </div>
  </CatalogWorkspace>;
}

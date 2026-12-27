import Image from "next/image";
import { notFound } from "next/navigation";
import type { CatalogAdminDetail } from "@ccraices/shared/supplier-catalog";
import { StoreLink as Link } from "../../../store-link";
import { Back } from "../../../proveedores/tienda/catalog-ui";
import { loadCatalog } from "../../../storefront";
import { productImage } from "../../../media/photo-path";
import catalog from "../../../proveedores/tienda/catalog.module.css";
import { query, readFilters, type Search } from "../queue-filters";
import { money } from "../../../../data/market";
import { catalogDate, fieldLabel, fieldNames, kinds, statusLabel } from "../../../proveedores/tienda/request-fields";
import { adminRequest, catalogAdminPath } from "../access";
import { ReviewForm } from "../forms";
import styles from "../panel.module.css";

export const metadata = { title: "Revisión de solicitud | Raíces" };

function formatValue(field: string, value: string | number | null) {
  if (value === null || value === "") return "Sin dato";
  return field === "priceCop" ? money(Number(value)) + " COP" : value;
}

export default async function CatalogReview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Search> }) {
  const { id } = await params;
  const [result, products, search] = await Promise.all([
    adminRequest<CatalogAdminDetail>("/requests/" + encodeURIComponent(id)), loadCatalog(), searchParams,
  ]);
  const { store, status, page } = readFilters(search);
  const back = catalogAdminPath + query(status, store, page);
  if ("error" in result) {
    if (result.status === 404) notFound();
    return <><Back href={back}>Revisión de catálogo</Back><p role="alert">{result.error}</p></>;
  }
  const request = result.data;
  const { kind, previous, proposal } = request;
  const proposedPhoto = request.photoId ? "/media/revision/" + request.photoId : null;
  const publishedPhoto = previous && (previous.imageKey !== undefined ? productImage(previous.imageKey) :
    products.products.find(item => item.sku === previous.sku)?.image);
  const comparePhoto = kind === "SOL-02" && !!previous && !!proposedPhoto;
  const image = comparePhoto ? null : proposedPhoto ?? publishedPhoto;
  return <>
    <Back href={back}>Revisión de catálogo</Back>
    <header className={styles.heading}>
      {image && <Image src={image} alt="" width={82} height={82} unoptimized />}
      <div>
        <p>{request.storeName}</p>
        <h1>{request.subject}</h1>
        <div className={styles.meta}>{kinds[kind]}<span className={catalog.badge} data-state={request.status}>{statusLabel[request.status]}</span></div>
      </div>
    </header>
    <div className={styles.review}>
      <section>
        <table className={styles.compare}>
          <caption>{previous ? "Comparación de cambios" : "Ficha del producto"}</caption>
          <thead><tr><th scope="col">Campo</th>{previous && <th scope="col">Al radicar</th>}<th scope="col">Propuesta</th></tr></thead>
          <tbody>
            {comparePhoto && <tr data-changed="true">
              <th scope="row">Foto del producto</th>
              <td>{publishedPhoto && (!publishedPhoto.startsWith("/media/") ||
                (request.status !== "published" && !request.baselineChanged))
                ? <Image className={styles.comparePhoto} src={publishedPhoto} alt="Foto al radicar" width={96} height={96} unoptimized />
                : publishedPhoto ? "Foto anterior" : "Sin foto"}</td>
              <td><Image className={styles.comparePhoto} src={proposedPhoto} alt="Foto propuesta" width={96} height={96} unoptimized /></td>
            </tr>}
            {kind === "SOL-13" && <tr><th scope="row">Visibilidad</th><td>Publicado</td><td>Retiro del catálogo</td></tr>}
            {fieldNames[kind].filter(field => field !== "reason").map(field => {
              const original = previous && field in previous ? previous[field as keyof typeof previous] : null;
              const next = proposal[field] ?? null;
              const changed = field === "priceCop" ? Number(original) !== Number(next) : original !== next;
              return <tr key={field} data-changed={!!previous && changed}>
                <th scope="row">{fieldLabel(field)}</th>
                {previous && <td>{formatValue(field, original ?? null)}</td>}<td>{formatValue(field, next)}</td>
              </tr>;
            })}
          </tbody>
        </table>
        <div className={styles.reason}><h2>Motivo de la solicitud</h2><p>{proposal.reason}</p></div>
      </section>
      <aside>
        {(request.decision || request.status === "submitted" || request.status === "approved") && <section className={styles.decision}>
          <h2>{request.status === "approved" ? "Publicación" : "Decisión"}</h2>
          {!request.ownRequest && request.status === "submitted" && !request.canReview && <p>Pendiente de revisión.</p>}
          {request.ownRequest && request.status === "submitted" && <p>En tu tienda puedes aplicar el cambio si tienes permiso directo. En caso contrario, otra persona debe revisarlo.
            {" "}<Link className="text-link" href={"/proveedores/tienda/solicitudes/" + id}>Ver en mi tienda</Link></p>}
          {request.decision && <p>{request.decision}</p>}
          {request.baselineChanged && <p>Los datos publicados cambiaron. Hace falta una propuesta actualizada para publicar.</p>}
          {request.status === "submitted" && request.canReview
            ? <ReviewForm key="review" id={id} publish={false} />
            : request.status === "approved" && request.canPublish && !request.baselineChanged
              ? <ReviewForm key="publish" id={id} publish />
              : request.status === "approved" && !request.baselineChanged && <p>Pendiente de publicación.</p>}
        </section>}
        <section className={styles.history}>
          <h2>Historial</h2>
          <ol>
            {[
              ["Envío", request.submittedAt, request.submittedBy],
              [request.status === "declined" ? "Rechazo" : "Aprobación", request.reviewedAt, request.reviewedByName],
              ["Publicación", request.publishedAt, request.publishedByName],
            ].map(([label, date, person]) => date && <li key={label}>
              <strong>{label}</strong><time dateTime={date}>{catalogDate.format(new Date(date))}</time>
              {person && <small>{person}</small>}
            </li>)}
          </ol>
          <details>
            <summary>Datos de la solicitud</summary>
            <dl>
              <dt>Radicado</dt><dd>{request.id}</dd>
              <dt>Trámite</dt><dd>{kind}</dd>
              {previous && <><dt>SKU</dt><dd>{previous.sku}</dd></>}
            </dl>
          </details>
        </section>
      </aside>
    </div>
  </>;
}

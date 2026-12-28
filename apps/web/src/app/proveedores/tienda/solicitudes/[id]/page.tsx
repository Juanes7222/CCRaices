import type { CatalogRequest } from "@ccraices/shared/supplier-catalog";
import Image from "next/image";
import { StoreLink as Link } from "../../../../store-link";
import { money } from "../../../../../data/market";
import { requestFilter } from "../filters";
import { nextIncomplete, proposalSteps } from "../steps";
import { ProposalProgress } from "../progress";
import { Back, CatalogWorkspace, requestsPath, catalogPath } from "../../catalog-ui";
import { readCatalogAdminAccess } from "../../../../administracion/catalogo/access";
import { catalogRequest, readStore } from "../../catalog-data";
import { catalogDate, fieldLabel, kinds, statusLabel } from "../../request-fields";
import { PublishChange, SubmitProposal } from "../forms";
import { ProductForm } from "../product-form";
import { ProductReview } from "../product-review";
import styles from "../../catalog.module.css";

export const metadata = { title: "Detalle de catálogo | Raíces" };

export default async function ProposalDetail({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ pagina?: string; estado?: string; editar?: string; paso?: string; guardado?: string; radicada?: string }>;
}) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const { editar, paso, guardado, radicada } = search;
  const { query } = requestFilter(search);
  const result = await catalogRequest<CatalogRequest>("/requests/" + encodeURIComponent(id));
  const access = (await readStore()).data;
  const store = access?.storeSlug;
  const storeDraft = access?.storePublished === false;
  const own = result.data?.ownRequest && ["draft", "submitted"].includes(result.data.status);
  const directStore = store && result.data && own && (await readCatalogAdminAccess(store)).direct.includes(result.data.kind) ? store : undefined;
  return <CatalogWorkspace current={directStore ? "store" : "requests"}>
    {directStore && !query.size ? <Back href={catalogPath}>Productos</Back> :
      <Back href={requestsPath + (query.size ? "?" + query : "")}>Solicitudes</Back>}
    {"error" in result ? <p role="alert">{result.error}</p> : <Details storeDraft={storeDraft} directStore={directStore} listQuery={query.toString()} request={result.data} edit={editar === "1"} step={Number(paso)} saved={guardado === "1"} sent={radicada === "1"} />}
  </CatalogWorkspace>;
}

function Details({ request, edit, step, saved, sent, listQuery, directStore, storeDraft }: { storeDraft: boolean; directStore?: string; listQuery: string; request: CatalogRequest; edit: boolean; step: number; saved: boolean; sent: boolean }) {
  const { id, kind, status, proposal, previous, revision, decision, submittedAt, reviewedAt, publishedAt, editable } = request;
  const steps = proposalSteps(kind, !!directStore);
  const pending = nextIncomplete(steps, proposal);
  const editing = editable && edit && (pending >= 0 || steps[step] !== undefined);
  const reviewingProduct = kind === "SOL-01" && editable && !editing && pending < 0;
  const path = requestsPath + "/" + id;
  const editPath = path + "?editar=1&" + (listQuery ? listQuery + "&" : "") + "paso=";
  if (reviewingProduct) return <ProductReview values={proposal} steps={steps} editPath={editPath} direct={!!directStore} photoId={request.photoId}>
    {storeDraft ? <p>Producto guardado en borrador. Podrás publicarlo cuando la tienda esté activa.</p> :
      directStore ? <PublishChange store={directStore} id={id} revision={revision} kind={kind} /> :
      <SubmitProposal id={id} revision={revision} />}
  </ProductReview>;
  const currentPrice = previous ? Number(previous.priceCop) : 0;
  const proposedPrice = Number(proposal.priceCop);
  const priceDifference = proposedPrice - currentPrice;
  return <>
    <header className={styles.dossierTitle}>
      <h1>{editable && !editing ? directStore ? "Revisa el producto" : "Revisa tu propuesta" : kinds[kind]}</h1>
      {!editing && <span className={styles.badge} data-state={status}>{statusLabel[status]}</span>}
      {!editing && request.photoId && <Image src={"/media/borradores/" + request.photoId} alt={proposal.name || "Foto del producto"} width={144} height={144} unoptimized />}
      {previous ? <p>{previous.name} / {previous.sku}</p> : !editing && proposal.name && <p>{proposal.name}</p>}
    </header>
    {editing ? <>
      <ProductForm key={revision + ":" + step} previous={previous ?? undefined} step={step} saved={saved} photoId={request.photoId} context={{ id, kind, revision, listQuery, directStore, sku: previous?.sku }} initial={proposal} />
    </> : <>
      {editable && pending < 0 && <ProposalProgress current={steps.length} steps={steps} />}
      {sent && !directStore && status === "submitted" && <p role="status" className={styles.saved}>Solicitud enviada. Puedes consultar la decisión en Solicitudes.</p>}
      {status === "approved" && <p className={styles.saved}>El cambio está aprobado y pendiente de publicación.</p>}
      {submittedAt && <dl className={styles.receipt}>
        <dt>Radicado</dt><dd>{id}</dd>
        <dt>Envío</dt><dd>{catalogDate.format(new Date(submittedAt))}</dd>
        {reviewedAt && <><dt>Decisión</dt><dd>{catalogDate.format(new Date(reviewedAt))}{decision && <p>{decision}</p>}</dd></>}
        {publishedAt && <><dt>Publicación</dt><dd>{catalogDate.format(new Date(publishedAt))}</dd></>}
      </dl>}
      <section className={styles.comparison} aria-label="Datos del producto">
        {steps.map(({ title, fields }, index) => <section key={title}>
          <header><h2>{title}</h2>
            {editable && <Link className="text-link" href={editPath + index}>Editar<span className="sr-only"> {title}</span></Link>}
          </header>
          {fields.map(field => {
          const original = previous && field in previous ? previous[field as keyof typeof previous] : null;
          const display = (value: string | number) => field === "priceCop" && Number(value) ? money(Number(value)) : value;
          return <div key={field} data-pair={original !== null}>
            <strong>{fieldLabel(field)}</strong>
            {original !== null && <p><small>Vigente al solicitar</small>{display(original ?? "")}</p>}
            <p>{original !== null && <small>{directStore ? "Nuevo valor" : "Propuesta"}</small>}{display(proposal[field] || "Pendiente")}</p>
          </div>;
        })}
        </section>)}
      </section>
      {kind === "SOL-03" && currentPrice > 0 && proposedPrice > 0 && <p className={styles.saved}>
        Diferencia {money(priceDifference)} COP ({new Intl.NumberFormat("es-CO", { style: "percent", maximumFractionDigits: 2 })
          .format(priceDifference / currentPrice)})
      </p>}
      {!editable && !directStore && <Link href={catalogPath} className="text-link">Volver a productos</Link>}
      {!storeDraft && (directStore && pending < 0 ? <PublishChange store={directStore} id={id} revision={revision} kind={kind} /> : editable && <div className={styles.previewActions}>
        {pending < 0 ? <SubmitProposal id={id} revision={revision} /> :
          <Link className="btn primary" href={editPath + pending}>Completar {steps[pending].title.toLowerCase()}</Link>}
      </div>)}
    </>}
  </>;
}

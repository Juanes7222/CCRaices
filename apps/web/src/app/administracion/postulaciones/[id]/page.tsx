import type { SupplierApplicationReview } from "@ccraices/shared/suppliers";
import { notFound } from "next/navigation";
import { Back } from "../../../proveedores/tienda/catalog-ui";
import { catalogDate } from "../../../proveedores/tienda/request-fields";
import { DossierSummary } from "../../../proveedores/registro/dossier";
import catalog from "../../../proveedores/tienda/catalog.module.css";
import { adminRequest } from "../../catalogo/access";
import s from "../../catalogo/panel.module.css";
import { applicationQuery, applicationsPath, readFilters, type ApplicationSearch } from "../filters";
import { ApplicationReviewForm } from "../review-form";

const outcome = { pending: "Pendiente", approved: "Aprobación preliminar", declined: "Rechazada" };

function ReviewDate({ value }: { value: string }) {
  return <time dateTime={value}>{catalogDate.format(new Date(value))}</time>;
}

export default async function ApplicationDetail({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<ApplicationSearch>;
}) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const { status, page } = readFilters(search);
  const query = applicationQuery(status, page);
  const back = applicationsPath + (query.size ? "?" + query : "");
  const result = await adminRequest<SupplierApplicationReview>("/applications/" + encodeURIComponent(id));
  if ("error" in result) {
    if (result.status === 404) notFound();
    return <><Back href={back}>Postulaciones</Back><p role="alert" className={s.notice}>{result.error}</p></>;
  }
  const application = result.data;
  return <>
    <Back href={back}>Postulaciones</Back>
    <header className={s.heading}><div>
      <h1>{application.businessName}</h1>
      <span className={catalog.badge} data-state={application.status}>{outcome[application.status]}</span>
    </div></header>
    <div className={s.review}>
      <section aria-label="Expediente de la postulación">
        {application.dossier ? <DossierSummary sections={application.dossier} /> : <section className={s.reason}>
          <h2>Oficio</h2><p>{application.businessActivity}</p>
          <p>Este radicado se creó antes de que estuviera disponible el expediente por secciones.</p>
        </section>}
        <section className={s.history}>
          <details>
            <summary>Datos del radicado</summary>
            <dl>
              <dt>Radicado</dt><dd>{application.id}</dd>
              <dt>Cuenta</dt><dd>{application.applicantName}</dd>
              <dt>Correo</dt><dd>{application.applicantEmail}</dd>
              <dt>Enviado el</dt><dd><ReviewDate value={application.submittedAt} /></dd>
            </dl>
          </details>
        </section>
      </section>
      <aside className={s.decision}>
        <h2>Decisión</h2>
        {application.status === "pending"
          ? application.ownApplication
            ? <p>Otra persona con acceso al panel debe revisar tu postulación.</p>
            : <ApplicationReviewForm id={id} backQuery={query.toString()} />
          : <>
            {search.guardada === "1" && <p role="status">Decisión guardada.</p>}
            <p>{application.decision || "La decisión anterior se registró sin motivo."}</p>
            {application.reviewedAt && <p>
              {application.reviewedByName && <>{application.reviewedByName}<br /></>}
              <ReviewDate value={application.reviewedAt} />
            </p>}
          </>}
      </aside>
    </div>
  </>;
}

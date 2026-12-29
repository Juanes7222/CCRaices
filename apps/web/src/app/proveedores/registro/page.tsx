import type { SupplierRegistration } from "@ccraices/shared/suppliers";
import Image from "next/image";
import { ArrowRight, RefreshCw } from "lucide-react";
import { StoreLink as Link } from "../../store-link";
import { AccountForm } from "../../account-form";
import { accountRequest } from "../../account-api";
import { loadCatalog } from "../../storefront";
import { permissionLabels } from "../../administracion/catalogo/permission-labels";
import { InvitationForm } from "./application-form";
import { DossierEditor, DossierSummary } from "./dossier";
import { applicationUrl } from "./dossier-steps";
import { WorkshopPhoto, AccessStep, type Workshop } from "./workshop";
import styles from "../supplier.module.css";

export const metadata = { title: "Registro de proveedor | Raíces" };
const date = new Intl.DateTimeFormat("es-CO", { dateStyle: "long", timeStyle: "short", timeZone: "America/Bogota" });

export default async function SupplierRegistrationPage({ searchParams }: { searchParams: Promise<{ modo?: string; paso?: string }> }) {
  const params = await searchParams;
  const result = await accountRequest<SupplierRegistration>("/supplier/registration");
  const showApplication = params.modo === "postulacion";
  const showWorkshops = "error" in result || (!showApplication && (result.data.invitation || result.data.storeSlug || (!result.data.application && !result.data.draft)));
  const stores = showWorkshops ? (await loadCatalog()).stores : [];
  const signIn = params.modo === "ingreso";
  const shops = stores.flatMap(({ id, name, unit, image }) => image ? [{ id, name, unit, image }] : []);
  const first = Math.max(0, shops.findIndex(shop => shop.id === "juan"));
  const workshops = [...shops.slice(first), ...shops.slice(0, first)];

  return <section className={styles.access}>
    {"error" in result ? <>
      <WorkshopPhoto shops={workshops} />
      <AccessStep step={signIn ? undefined : 1}>
        {result.status === 401
          ? <AccountForm next={signIn ? "proveedores" : showApplication ? "postulacion-proveedor" : "registro-proveedor"}
            startWithRegistration={!signIn} />
          : <><h1>Acceso a tu tienda</h1><p role="alert" className={styles.error}>{result.error}</p>
            <a href="/proveedores/registro" className="text-link">Volver a intentar</a></>}
        {signIn && result.status === 401 && <Link href={applicationUrl} className="text-link">Quiero postular mi negocio <ArrowRight aria-hidden /></Link>}
      </AccessStep>
    </> : <RegistrationStatus registration={result.data} shops={workshops} showApplication={showApplication} requestedStep={params.paso} />}
  </section>;
}

function RegistrationStatus({ registration, shops, showApplication, requestedStep }: {
  registration: SupplierRegistration; shops: Workshop[]; showApplication: boolean; requestedStep?: string;
}) {
  const { storeName, storeSlug, invitation, application } = registration;
  if (!showApplication && (storeName || invitation)) return <>
    <WorkshopPhoto shops={shops} selected={storeSlug ?? invitation?.storeSlug} />
    <AccessStep>
      {invitation ? <>
        <h1>Te invitaron a <em>{invitation.storeName}</em></h1>
        <p>Al aceptar podrás consultar el catálogo y realizar estas tareas.</p>
        <ul className={styles.invitedPermissions}>{invitation.permissions.map(key => <li key={key}>{permissionLabels[key]}</li>)}</ul>
        <p className={styles.expiry}>Vence el {date.format(new Date(invitation.expiresAt))}</p>
        <InvitationForm id={invitation.id} />
      </> : <>
        <h1>Tu tienda está <em>vinculada</em></h1>
        <p>Ya puedes entrar al equipo de <strong>{storeName}</strong>.</p>
        <Link className="btn primary" href="/proveedores">Entrar a mi tienda <ArrowRight aria-hidden /></Link>
      </>}
      <Link href={applicationUrl} className="text-link">
        {registration.draft ? "Continuar mi postulación" : application ? "Ver mi postulación" : "Postular mi propio negocio"}
      </Link>
    </AccessStep>
  </>;

  if (!showApplication && !application && !registration.draft) return <>
    <WorkshopPhoto shops={shops} />
    <AccessStep>
      <h1>Vende en <em>Raíces</em></h1>
      <p>Presenta tu negocio y el primer producto que quieres vender.</p>
      <Link href={applicationUrl} className="btn primary">Postular mi negocio <ArrowRight aria-hidden /></Link>
      <details className={styles.help}>
        <summary>Ya trabajo en una tienda</summary>
        <p>Entra con la cuenta que recibió la invitación de administración. Puedes vincular Google en <Link href="/mi-cuenta">Mi cuenta</Link>.</p>
      </details>
    </AccessStep>
  </>;

  const reviewing = application?.status === "pending" || application?.status === "approved";
  return <>
    <figure className={styles.photo}>
      <Image src="/imagenes/cuero.webp" alt="" fill unoptimized loading="eager" />
      <figcaption><div><span>Oficios de Cartago</span><strong>Marroquinería</strong></div></figcaption>
    </figure>
    <AccessStep step={reviewing ? 3 : undefined}>
      {reviewing ? <>
        {application.status === "pending" ? <>
          <h1>Postulación en <em>revisión</em></h1>
          <p>Recibimos la propuesta de <strong>{application.businessName}</strong>. Aquí puedes consultar la decisión.</p>
        </> : <>
          <h1>Aprobación <em>preliminar</em></h1>
          <p><strong>{application.businessName}</strong> pasó la primera revisión. La formalización y la activación de la tienda siguen pendientes.</p>
          {application.decision && <div className={styles.decision} data-status="approved">
            <strong>Motivo de la aprobación</strong><p>{application.decision}</p>
          </div>}
          <Link href="/proveedores/registro/documentos" className="btn primary">Ir a mis documentos <ArrowRight aria-hidden /></Link>
          <Link href="/proveedores/registro/contrato" className="text-link">Consultar mi contrato</Link>
        </>}
        <dl className={styles.facts}>
          <dt>Fecha de postulación</dt><dd><time dateTime={application.submittedAt}>{date.format(new Date(application.submittedAt))}</time></dd>
          <dt>Radicado</dt><dd>{application.id}</dd>
        </dl>
        {application.dossier && <details className={styles.help}>
          <summary>Ver expediente enviado</summary>
          <DossierSummary sections={application.dossier} />
        </details>}
        <a href={applicationUrl} className="text-link"><RefreshCw aria-hidden /> Actualizar estado</a>
      </> : <DossierEditor application={application} draft={registration.draft} requestedStep={requestedStep} />}
      {invitation || storeName
        ? <Link href={invitation ? "/proveedores/registro" : "/proveedores"} className="text-link">{invitation ? "Ver mi invitación" : "Volver a mi tienda"}</Link>
        : <details className={styles.help}>
          <summary>¿Ya trabajas en una tienda de Raíces?</summary>
          <p>Administración debe invitarte. Vincula Google en <Link href="/mi-cuenta">Mi cuenta</Link> y entra con el correo invitado.</p>
        </details>}
    </AccessStep>
  </>;
}

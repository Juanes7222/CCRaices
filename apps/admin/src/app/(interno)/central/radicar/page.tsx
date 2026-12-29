import { randomUUID } from "node:crypto";
import type { InternalRequestOptions } from "@ccraices/shared/internal-inbox";
import Link from "next/link";
import { panelRequest } from "../../../api";
import { FilingForm } from "./form";

export const metadata = { title: "Radicar solicitud interna" };

export default async function FileInternalRequestPage() {
  const result = await panelRequest<InternalRequestOptions>("/requests/types");
  return <>
    <Link className="return" href="/central">Volver a la central</Link>
    <header className="page-heading"><h1>Radicar solicitud interna</h1></header>
    {"error" in result ? <p role="alert">{result.error}</p> :
      <section className="sheet decision"><FilingForm requestKey={randomUUID()} {...result.data} /></section>}
  </>;
}

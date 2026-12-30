import { redirect } from "next/navigation";
import { Dashboard } from "@ccraices/reports";
import type { SalesReport } from "@ccraices/shared/reports";
import { panelRequest } from "../../api";

export const metadata = { title: "Reportes | Raíces" };

export default async function Reports({ searchParams }: { searchParams: Promise<{ dias?: string; tienda?: string; desde?: string; hasta?: string }> }) {
  const { dias, tienda, desde, hasta } = await searchParams;
  const query = new URLSearchParams();
  if (dias !== undefined) query.set("days", dias);
  if (desde !== undefined) query.set("from", desde);
  if (hasta !== undefined) query.set("to", hasta);
  if (tienda) query.set("store", tienda);
  const result = await panelRequest<SalesReport>("/reports?" + query);
  if ("error" in result && result.status === 403) redirect("/central");
  return "data" in result ? <Dashboard report={result.data} /> : <>
    <h1>Reportes</h1><p role="alert">{result.error}</p>
    <a className="return" href="/reportes">Volver a intentar</a>
  </>;
}

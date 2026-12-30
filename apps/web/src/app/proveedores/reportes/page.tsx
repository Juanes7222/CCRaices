import { redirect } from "next/navigation";
import { Dashboard } from "@ccraices/reports";
import type { SalesReport } from "@ccraices/shared/reports";
import { accountRequest } from "../../account-api";
import { CatalogWorkspace } from "../tienda/catalog-ui";

export const metadata = { title: "Reportes de tienda | Raíces" };

export default async function Reports({ searchParams }: { searchParams: Promise<{ dias?: string; desde?: string; hasta?: string }> }) {
  const { dias, desde, hasta } = await searchParams;
  const query = new URLSearchParams();
  if (dias !== undefined) query.set("days", dias);
  if (desde !== undefined) query.set("from", desde);
  if (hasta !== undefined) query.set("to", hasta);
  const result = await accountRequest<SalesReport>("/supplier/orders/report?" + query);
  if ("error" in result && result.status === 401) redirect("/proveedores/registro?modo=ingreso");
  if ("error" in result && result.status === 403) redirect("/proveedores");
  return <CatalogWorkspace current="reports">
    {"data" in result ? <Dashboard report={result.data} /> : <>
      <h1>Reportes</h1><p role="alert">{result.error}</p>
      <a className="text-link" href="/proveedores/reportes">Volver a intentar</a>
    </>}
  </CatalogWorkspace>;
}
